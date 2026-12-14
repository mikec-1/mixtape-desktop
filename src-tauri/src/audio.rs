//! Native macOS audio engine: CoreAudio AUHAL output (per-app device routing without touching
//! system default), NewTimePitch time-stretching, 10-band peaking EQ, 6-band spectrum tap,
//! Symphonia container/codec decoding, and Apple AudioToolbox Opus decoding.

use std::collections::{BTreeMap, HashMap, VecDeque};
use std::ffi::c_void;
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use std::sync::{Arc, Condvar, Mutex, OnceLock};
use symphonia::core::audio::{AudioBufferRef, Signal};
use symphonia::core::codecs::{CodecParameters, DecoderOptions, CODEC_TYPE_OPUS};
use symphonia::core::conv::FromSample;
use symphonia::core::errors::Error as SymphoniaError;
use symphonia::core::formats::{FormatOptions, FormatReader, Packet, SeekMode, SeekTo};
use symphonia::core::io::{MediaSource, MediaSourceStream};
use symphonia::core::meta::MetadataOptions;
use symphonia::core::probe::Hint;
use symphonia::core::units::{Time, TimeBase};
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{AppHandle, Emitter};

const fn code(s: &[u8; 4]) -> u32 {
    u32::from_be_bytes(*s)
}

#[allow(non_upper_case_globals)]
mod ca_const {
    use super::code;
    pub const kAudioFormatLinearPCM: u32 = code(b"lpcm");
    pub const kAudioFormatOpus: u32 = code(b"opus");
    pub const kAudioFormatFlagIsFloat: u32 = 1;
    pub const kAudioFormatFlagIsPacked: u32 = 8;
    pub const kAudioFormatFlagIsNonInterleaved: u32 = 32;

    pub const kAudioUnitType_Output: u32 = code(b"auou");
    pub const kAudioUnitSubType_HALOutput: u32 = code(b"ahal");
    pub const kAudioUnitType_FormatConverter: u32 = code(b"aufc");
    pub const kAudioUnitSubType_NewTimePitch: u32 = code(b"nutp");
    pub const kAudioUnitManufacturer_Apple: u32 = code(b"appl");

    pub const kAudioUnitScope_Global: u32 = 0;
    pub const kAudioUnitScope_Input: u32 = 1;
    pub const kAudioUnitScope_Output: u32 = 2;

    pub const kAudioUnitProperty_StreamFormat: u32 = 8;
    pub const kAudioUnitProperty_MaximumFramesPerSlice: u32 = 14;
    pub const kAudioUnitProperty_SetRenderCallback: u32 = 23;
    pub const kAudioOutputUnitProperty_CurrentDevice: u32 = 2000;
    pub const kNewTimePitchParam_Rate: u32 = 0;
    pub const kNewTimePitchParam_Pitch: u32 = 1;
}
use ca_const::*;

const MAX_FRAMES: u32 = 4096;
const RING_SECS: usize = 4;
const EQ_FREQS: [f64; 10] = [32.0, 64.0, 125.0, 250.0, 500.0, 1000.0, 2000.0, 4000.0, 8000.0, 16000.0];
const SPECTRUM_FREQS: [f64; 6] = [60.0, 180.0, 500.0, 1400.0, 3800.0, 9000.0];

#[repr(C)]
#[derive(Clone, Copy)]
struct AudioComponentDescription {
    component_type: u32,
    component_sub_type: u32,
    component_manufacturer: u32,
    component_flags: u32,
    component_flags_mask: u32,
}

#[repr(C)]
#[derive(Clone, Copy, Default)]
struct AudioStreamBasicDescription {
    sample_rate: f64,
    format_id: u32,
    format_flags: u32,
    bytes_per_packet: u32,
    frames_per_packet: u32,
    bytes_per_frame: u32,
    channels_per_frame: u32,
    bits_per_channel: u32,
    reserved: u32,
}

#[repr(C)]
#[derive(Clone, Copy, Default)]
struct AudioStreamPacketDescription {
    start_offset: i64,
    variable_frames_in_packet: u32,
    data_byte_size: u32,
}

#[repr(C)]
#[derive(Clone, Copy)]
struct AudioBuffer {
    number_channels: u32,
    data_byte_size: u32,
    data: *mut c_void,
}

#[repr(C)]
struct AudioBufferList {
    number_buffers: u32,
    buffers: [AudioBuffer; 2],
}

#[repr(C)]
#[derive(Clone, Copy, Default)]
struct SMPTETime {
    subframes: i16,
    subframe_divisor: i16,
    counter: u32,
    time_type: u32,
    flags: u32,
    hours: i16,
    minutes: i16,
    seconds: i16,
    frames: i16,
}

#[repr(C)]
#[derive(Clone, Copy, Default)]
struct AudioTimeStamp {
    sample_time: f64,
    host_time: u64,
    rate_scalar: f64,
    word_clock_time: u64,
    smpte_time: SMPTETime,
    flags: u32,
    reserved: u32,
}

type AURenderCallback = unsafe extern "C" fn(
    in_ref_con: *mut c_void,
    io_action_flags: *mut u32,
    in_time_stamp: *const AudioTimeStamp,
    in_bus_number: u32,
    in_number_frames: u32,
    io_data: *mut AudioBufferList,
) -> i32;

#[repr(C)]
struct AURenderCallbackStruct {
    input_proc: AURenderCallback,
    input_proc_ref_con: *mut c_void,
}

type AudioConverterComplexInputDataProc = unsafe extern "C" fn(
    in_audio_converter: *mut c_void,
    io_number_data_packets: *mut u32,
    io_data: *mut AudioBufferList,
    out_data_packet_description: *mut *mut AudioStreamPacketDescription,
    in_user_data: *mut c_void,
) -> i32;

#[link(name = "AudioToolbox", kind = "framework")]
unsafe extern "C" {
    fn AudioComponentFindNext(in_component: *mut c_void, in_desc: *const AudioComponentDescription) -> *mut c_void;
    fn AudioComponentInstanceNew(in_component: *mut c_void, out_instance: *mut *mut c_void) -> i32;
    fn AudioComponentInstanceDispose(in_instance: *mut c_void) -> i32;
    fn AudioUnitInitialize(in_unit: *mut c_void) -> i32;
    fn AudioUnitUninitialize(in_unit: *mut c_void) -> i32;
    fn AudioOutputUnitStart(ci: *mut c_void) -> i32;
    fn AudioOutputUnitStop(ci: *mut c_void) -> i32;
    fn AudioUnitSetProperty(
        in_unit: *mut c_void,
        in_id: u32,
        in_scope: u32,
        in_element: u32,
        in_data: *const c_void,
        in_data_size: u32,
    ) -> i32;
    fn AudioUnitSetParameter(
        in_unit: *mut c_void,
        in_id: u32,
        in_scope: u32,
        in_element: u32,
        in_value: f32,
        in_buffer_offset_in_frames: u32,
    ) -> i32;
    fn AudioUnitRender(
        in_unit: *mut c_void,
        io_action_flags: *mut u32,
        in_time_stamp: *const AudioTimeStamp,
        in_output_bus_number: u32,
        in_number_frames: u32,
        io_data: *mut AudioBufferList,
    ) -> i32;
    fn AudioUnitReset(in_unit: *mut c_void, in_scope: u32, in_element: u32) -> i32;
    fn AudioConverterNew(
        in_source_format: *const AudioStreamBasicDescription,
        in_destination_format: *const AudioStreamBasicDescription,
        out_audio_converter: *mut *mut c_void,
    ) -> i32;
    fn AudioConverterDispose(in_audio_converter: *mut c_void) -> i32;
    fn AudioConverterReset(in_audio_converter: *mut c_void) -> i32;
    fn AudioConverterFillComplexBuffer(
        in_audio_converter: *mut c_void,
        in_input_data_proc: AudioConverterComplexInputDataProc,
        in_input_data_proc_user_data: *mut c_void,
        io_output_data_packet_size: *mut u32,
        out_output_data: *mut AudioBufferList,
        out_packet_description: *mut AudioStreamPacketDescription,
    ) -> i32;
}

/// Thread-safe growable stream buffer so Symphonia can start decoding on chunk 0 while remaining chunks download.
#[derive(Clone)]
pub struct StreamBuffer {
    inner: Arc<(Mutex<StreamInner>, Condvar)>,
    pos: u64,
}

struct StreamInner {
    data: Vec<u8>,
    pending: BTreeMap<usize, Vec<u8>>,
    next_index: usize,
    total_size: Option<u64>,
    eof: bool,
    aborted: bool,
}

impl StreamBuffer {
    pub fn new(total_size: Option<u64>) -> Self {
        Self {
            inner: Arc::new((
                Mutex::new(StreamInner {
                    data: Vec::new(),
                    pending: BTreeMap::new(),
                    next_index: 0,
                    total_size,
                    eof: false,
                    aborted: false,
                }),
                Condvar::new(),
            )),
            pos: 0,
        }
    }

    pub fn push_chunk(&self, index: usize, bytes: Vec<u8>) {
        let (lock, cv) = &*self.inner;
        let mut g = lock.lock().unwrap();
        if g.aborted {
            return;
        }
        g.pending.insert(index, bytes);
        loop {
            let next_idx = g.next_index;
            let Some(chunk) = g.pending.remove(&next_idx) else { break };
            g.data.extend_from_slice(&chunk);
            g.next_index += 1;
        }
        cv.notify_all();
    }

    pub fn finish(&self) {
        let (lock, cv) = &*self.inner;
        let mut g = lock.lock().unwrap();
        g.eof = true;
        if g.total_size.is_none() {
            g.total_size = Some(g.data.len() as u64);
        }
        cv.notify_all();
    }

    pub fn abort(&self) {
        let (lock, cv) = &*self.inner;
        let mut g = lock.lock().unwrap();
        g.aborted = true;
        cv.notify_all();
    }

    pub fn is_eof(&self) -> bool {
        let (lock, _) = &*self.inner;
        lock.lock().unwrap().eof
    }
}

impl Read for StreamBuffer {
    fn read(&mut self, buf: &mut [u8]) -> std::io::Result<usize> {
        if buf.is_empty() {
            return Ok(0);
        }
        let (lock, cv) = &*self.inner;
        let mut g = lock.lock().unwrap();
        loop {
            if g.aborted {
                return Err(std::io::Error::new(std::io::ErrorKind::Interrupted, "aborted"));
            }
            let pos = self.pos as usize;
            if pos < g.data.len() {
                let n = (g.data.len() - pos).min(buf.len());
                buf[..n].copy_from_slice(&g.data[pos..pos + n]);
                self.pos += n as u64;
                return Ok(n);
            }
            if g.eof {
                return Ok(0);
            }
            g = cv.wait(g).unwrap();
        }
    }
}

impl Seek for StreamBuffer {
    fn seek(&mut self, style: SeekFrom) -> std::io::Result<u64> {
        let (lock, _) = &*self.inner;
        let g = lock.lock().unwrap();
        let end = g.total_size.or_else(|| g.eof.then_some(g.data.len() as u64));
        let next = match style {
            SeekFrom::Start(p) => p as i128,
            SeekFrom::Current(d) => self.pos as i128 + d as i128,
            SeekFrom::End(d) => {
                let len = end.ok_or_else(|| std::io::Error::new(std::io::ErrorKind::Unsupported, "unknown stream end"))?;
                len as i128 + d as i128
            }
        };
        if next < 0 {
            return Err(std::io::Error::new(std::io::ErrorKind::InvalidInput, "negative seek"));
        }
        self.pos = next as u64;
        Ok(self.pos)
    }
}

impl MediaSource for StreamBuffer {
    fn is_seekable(&self) -> bool {
        let (lock, _) = &*self.inner;
        let g = lock.lock().unwrap();
        g.total_size.is_some() || g.eof
    }

    fn byte_len(&self) -> Option<u64> {
        let (lock, _) = &*self.inner;
        let g = lock.lock().unwrap();
        g.total_size.or_else(|| g.eof.then_some(g.data.len() as u64))
    }
}

/// Decodes Opus packets using macOS AudioToolbox's native `AudioConverter` (`kAudioFormatOpus`).
struct OpusDecoder {
    converter: *mut c_void,
    channels: u32,
}

unsafe impl Send for OpusDecoder {}

struct OpusFeed<'a> {
    data: &'a [u8],
    pkt: AudioStreamPacketDescription,
    used: bool,
}

unsafe extern "C" fn opus_input_proc(
    _converter: *mut c_void,
    io_packets: *mut u32,
    io_data: *mut AudioBufferList,
    out_pkt_desc: *mut *mut AudioStreamPacketDescription,
    user_data: *mut c_void,
) -> i32 {
    unsafe {
        let feed = &mut *(user_data as *mut OpusFeed<'_>);
        let list = &mut *io_data;
        if feed.used || feed.data.is_empty() {
            *io_packets = 0;
            list.buffers[0].data = std::ptr::null_mut();
            list.buffers[0].data_byte_size = 0;
            return -1;
        }
        feed.used = true;
        *io_packets = 1;
        list.buffers[0].data = feed.data.as_ptr() as *mut c_void;
        list.buffers[0].data_byte_size = feed.data.len() as u32;
        if !out_pkt_desc.is_null() {
            *out_pkt_desc = &mut feed.pkt;
        }
        0
    }
}

impl OpusDecoder {
    fn new(channels: u32) -> Result<Self, i32> {
        let ch = channels.clamp(1, 2);
        let in_asbd = AudioStreamBasicDescription {
            sample_rate: 48000.0,
            format_id: kAudioFormatOpus,
            format_flags: 0,
            bytes_per_packet: 0,
            frames_per_packet: 960,
            bytes_per_frame: 0,
            channels_per_frame: ch,
            bits_per_channel: 0,
            reserved: 0,
        };
        let out_asbd = AudioStreamBasicDescription {
            sample_rate: 48000.0,
            format_id: kAudioFormatLinearPCM,
            format_flags: kAudioFormatFlagIsFloat | kAudioFormatFlagIsPacked,
            bytes_per_packet: 4 * ch,
            frames_per_packet: 1,
            bytes_per_frame: 4 * ch,
            channels_per_frame: ch,
            bits_per_channel: 32,
            reserved: 0,
        };
        let mut converter: *mut c_void = std::ptr::null_mut();
        let status = unsafe { AudioConverterNew(&in_asbd, &out_asbd, &mut converter) };
        if status != 0 || converter.is_null() {
            return Err(status);
        }
        Ok(Self { converter, channels: ch })
    }

    fn decode_packet(&mut self, packet: &[u8]) -> Result<Vec<f32>, i32> {
        let max_frames = 5760u32; // Opus max packet duration is 120 ms @ 48 kHz
        let mut raw = vec![0f32; (max_frames * self.channels) as usize];
        let mut out_frames = max_frames;
        let mut feed = OpusFeed {
            data: packet,
            pkt: AudioStreamPacketDescription {
                start_offset: 0,
                variable_frames_in_packet: 0,
                data_byte_size: packet.len() as u32,
            },
            used: false,
        };
        let mut out_list = AudioBufferList {
            number_buffers: 1,
            buffers: [
                AudioBuffer {
                    number_channels: self.channels,
                    data_byte_size: (raw.len() * 4) as u32,
                    data: raw.as_mut_ptr() as *mut c_void,
                },
                AudioBuffer {
                    number_channels: 0,
                    data_byte_size: 0,
                    data: std::ptr::null_mut(),
                },
            ],
        };
        let status = unsafe {
            AudioConverterFillComplexBuffer(
                self.converter,
                opus_input_proc,
                &mut feed as *mut OpusFeed<'_> as *mut c_void,
                &mut out_frames,
                &mut out_list,
                std::ptr::null_mut(),
            )
        };
        // `-1` from our input proc after the single packet is consumed means "no more input packets" — expected!
        if status != 0 && status != -1 {
            return Err(status);
        }
        let n = (out_frames * self.channels) as usize;
        raw.truncate(n);
        if self.channels == 1 {
            let mut stereo = Vec::with_capacity(n * 2);
            for s in raw {
                stereo.push(s);
                stereo.push(s);
            }
            return Ok(stereo);
        }
        Ok(raw)
    }

    fn reset(&mut self) {
        unsafe { AudioConverterReset(self.converter) };
    }
}

impl Drop for OpusDecoder {
    fn drop(&mut self) {
        if !self.converter.is_null() {
            unsafe { AudioConverterDispose(self.converter) };
        }
    }
}

/// Transparent C1-continuous soft-limiter above 0.85 to prevent raspy overdrive on boosted EQ peaks.
#[inline]
fn soft_limit(x: f32) -> f32 {
    let ax = x.abs();
    if ax <= 0.85 {
        x
    } else {
        x.signum() * (0.85 + 0.145 * ((ax - 0.85) / 0.145).tanh())
    }
}

/// 10-band stereo EQ: 32 Hz low-shelf, 64–8k Hz peaking (Q=1.41), 16 kHz high-shelf.
struct EqFilter {
    sample_rate: f64,
    gains: [f32; 10],
    version: u64,
    active: bool,
    preamp: f32,
    coeffs: [(f64, f64, f64, f64, f64); 10], // b0, b1, b2, a1, a2 (normalized by a0)
    state: [[[f64; 2]; 2]; 10],              // [band][channel][z1, z2]
}

impl EqFilter {
    fn new(sample_rate: f64) -> Self {
        let mut f = Self {
            sample_rate,
            gains: [0.0; 10],
            version: 0,
            active: false,
            preamp: 1.0,
            coeffs: [(1.0, 0.0, 0.0, 0.0, 0.0); 10],
            state: [[[0.0; 2]; 2]; 10],
        };
        f.recompute();
        f
    }

    fn set_gains(&mut self, gains: [f32; 10]) {
        if self.gains == gains {
            return;
        }
        self.gains = gains;
        self.recompute();
    }

    fn set_sample_rate(&mut self, sr: f64) {
        if (self.sample_rate - sr).abs() < 1.0 {
            return;
        }
        self.sample_rate = sr;
        self.state = [[[0.0; 2]; 2]; 10];
        self.recompute();
    }

    fn recompute(&mut self) {
        self.active = self.gains.iter().any(|&g| g.abs() > 0.01);
        if !self.active {
            self.preamp = 1.0;
            self.state = [[[0.0; 2]; 2]; 10];
            return;
        }
        let max_boost = self.gains.iter().copied().fold(0.0_f32, f32::max);
        let trim_db = (max_boost - 6.0).max(0.0) * 0.25;
        self.preamp = 10.0_f32.powf(-trim_db / 20.0);
        let q = 1.41_f64;
        for (i, &freq) in EQ_FREQS.iter().enumerate() {
            let db = self.gains[i] as f64;
            if db.abs() <= 0.01 || freq >= self.sample_rate * 0.49 {
                self.coeffs[i] = (1.0, 0.0, 0.0, 0.0, 0.0);
                continue;
            }
            let a = 10.0_f64.powf(db / 40.0);
            let w0 = 2.0 * std::f64::consts::PI * freq / self.sample_rate;
            let cos_w0 = w0.cos();
            let (b0, b1, b2, a1, a2) = if i == 0 {
                // Low-shelf (Q = 1/sqrt(2)) for full sub-bass extension
                let alpha = w0.sin() / (2.0 * std::f64::consts::FRAC_1_SQRT_2);
                let two_sqrt_a_alpha = 2.0 * a.sqrt() * alpha;
                let a0 = (a + 1.0) + (a - 1.0) * cos_w0 + two_sqrt_a_alpha;
                (
                    a * ((a + 1.0) - (a - 1.0) * cos_w0 + two_sqrt_a_alpha) / a0,
                    2.0 * a * ((a - 1.0) - (a + 1.0) * cos_w0) / a0,
                    a * ((a + 1.0) - (a - 1.0) * cos_w0 - two_sqrt_a_alpha) / a0,
                    -2.0 * ((a - 1.0) + (a + 1.0) * cos_w0) / a0,
                    ((a + 1.0) + (a - 1.0) * cos_w0 - two_sqrt_a_alpha) / a0,
                )
            } else if i == 9 {
                // High-shelf (Q = 1/sqrt(2)) for smooth air/brilliance
                let alpha = w0.sin() / (2.0 * std::f64::consts::FRAC_1_SQRT_2);
                let two_sqrt_a_alpha = 2.0 * a.sqrt() * alpha;
                let a0 = (a + 1.0) - (a - 1.0) * cos_w0 + two_sqrt_a_alpha;
                (
                    a * ((a + 1.0) + (a - 1.0) * cos_w0 + two_sqrt_a_alpha) / a0,
                    -2.0 * a * ((a - 1.0) + (a + 1.0) * cos_w0) / a0,
                    a * ((a + 1.0) + (a - 1.0) * cos_w0 - two_sqrt_a_alpha) / a0,
                    2.0 * ((a - 1.0) - (a + 1.0) * cos_w0) / a0,
                    ((a + 1.0) - (a - 1.0) * cos_w0 - two_sqrt_a_alpha) / a0,
                )
            } else {
                let alpha = w0.sin() / (2.0 * q);
                let a0 = 1.0 + alpha / a;
                (
                    (1.0 + alpha * a) / a0,
                    (-2.0 * cos_w0) / a0,
                    (1.0 - alpha * a) / a0,
                    (-2.0 * cos_w0) / a0,
                    (1.0 - alpha / a) / a0,
                )
            };
            self.coeffs[i] = (b0, b1, b2, a1, a2);
        }
    }

    fn process(&mut self, left: &mut [f32], right: &mut [f32]) {
        if !self.active {
            return;
        }
        for i in 0..10 {
            if self.gains[i].abs() <= 0.01 {
                continue;
            }
            let (b0, b1, b2, a1, a2) = self.coeffs[i];
            let [mut z1_l, mut z2_l] = self.state[i][0];
            let [mut z1_r, mut z2_r] = self.state[i][1];
            for (l, r) in left.iter_mut().zip(right.iter_mut()) {
                let xl = *l as f64;
                let yl = b0 * xl + z1_l;
                z1_l = b1 * xl - a1 * yl + z2_l;
                z2_l = b2 * xl - a2 * yl;
                *l = yl as f32;

                let xr = *r as f64;
                let yr = b0 * xr + z1_r;
                z1_r = b1 * xr - a1 * yr + z2_r;
                z2_r = b2 * xr - a2 * yr;
                *r = yr as f32;
            }
            self.state[i][0] = [z1_l, z2_l];
            self.state[i][1] = [z1_r, z2_r];
        }
        for s in left.iter_mut().chain(right.iter_mut()) {
            *s = soft_limit(*s * self.preamp);
        }
    }
}

/// Real-time 6-band bandpass filterbank for menu bar & DrawEq live spectrum bars.
struct SpectrumTap {
    sample_rate: f64,
    coeffs: [(f64, f64, f64, f64); 6], // b0, b2 (=-b0), a1, a2
    state: [[f64; 2]; 6],
    levels: [f32; 6],
}

impl SpectrumTap {
    fn new(sample_rate: f64) -> Self {
        let mut s = Self {
            sample_rate,
            coeffs: [(0.0, 0.0, 0.0, 0.0); 6],
            state: [[0.0; 2]; 6],
            levels: [0.0; 6],
        };
        s.recompute();
        s
    }

    fn set_sample_rate(&mut self, sr: f64) {
        if (self.sample_rate - sr).abs() < 1.0 {
            return;
        }
        self.sample_rate = sr;
        self.state = [[0.0; 2]; 6];
        self.recompute();
    }

    fn recompute(&mut self) {
        let q = 1.4_f64;
        for (i, &freq) in SPECTRUM_FREQS.iter().enumerate() {
            let f = freq.min(self.sample_rate * 0.45);
            let w0 = 2.0 * std::f64::consts::PI * f / self.sample_rate;
            let alpha = w0.sin() / (2.0 * q);
            let a0 = 1.0 + alpha;
            self.coeffs[i] = (alpha / a0, -alpha / a0, (-2.0 * w0.cos()) / a0, (1.0 - alpha) / a0);
        }
    }

    fn analyze(&mut self, left: &[f32], right: &[f32], out: &[AtomicU32; 6]) {
        if left.is_empty() {
            return;
        }
        let inv_n = 1.0 / left.len() as f64;
        for b in 0..6 {
            let (b0, b2, a1, a2) = self.coeffs[b];
            let [mut z1, mut z2] = self.state[b];
            let mut sum_sq = 0.0;
            for (&l, &r) in left.iter().zip(right.iter()) {
                let x = 0.5 * (l as f64 + r as f64);
                let y = b0 * x + z1;
                z1 = -a1 * y + z2;
                z2 = b2 * x - a2 * y;
                sum_sq += y * y;
            }
            self.state[b] = [z1, z2];
            let rms = (sum_sq * inv_n).sqrt();
            let norm = (rms * 3.5).clamp(0.0, 1.0) as f32;
            let prev = self.levels[b];
            let smooth = prev + (norm - prev) * if norm > prev { 0.55 } else { 0.2 };
            self.levels[b] = smooth;
            out[b].store(smooth.to_bits(), Ordering::Relaxed);
        }
    }
}

struct DeckRing {
    buf: VecDeque<f32>, // interleaved stereo [L, R, ...]
    src_rate: f64,
    phase: f64,
    prev_l: f32,
    prev_r: f32,
    last_l: f32,
    last_r: f32,
    curr_l: f32,
    curr_r: f32,
    have_sample: bool,
    played_src_frames: f64,
    duration_secs: f64,
    eof_decoded: bool,
}

impl DeckRing {
    fn new() -> Self {
        Self {
            buf: VecDeque::with_capacity(48000 * 2 * RING_SECS),
            src_rate: 48000.0,
            phase: 0.0,
            prev_l: 0.0,
            prev_r: 0.0,
            last_l: 0.0,
            last_r: 0.0,
            curr_l: 0.0,
            curr_r: 0.0,
            have_sample: false,
            played_src_frames: 0.0,
            duration_secs: 0.0,
            eof_decoded: false,
        }
    }

    fn reset(&mut self, src_rate: f64, start_secs: f64) {
        self.buf.clear();
        self.src_rate = src_rate.max(8000.0);
        self.phase = 0.0;
        self.prev_l = 0.0;
        self.prev_r = 0.0;
        self.last_l = 0.0;
        self.last_r = 0.0;
        self.curr_l = 0.0;
        self.curr_r = 0.0;
        self.have_sample = false;
        self.played_src_frames = start_secs.max(0.0) * self.src_rate;
        self.eof_decoded = false;
    }
}

struct Deck {
    ring: Mutex<DeckRing>,
    space_cv: Condvar,
    epoch: AtomicU64,
    client_seq: AtomicU64,
    playing: AtomicBool,
    active: AtomicBool,
    ended: AtomicBool,
    ended_emit: AtomicBool,
    volume: AtomicU32,
    current_gain: AtomicU32,
    seek_req: AtomicU64, // f64 bits, or u64::MAX when none
    active_stream: Mutex<Option<StreamBuffer>>,
    time_bits: AtomicU64,
    dur_bits: AtomicU64,
}

impl Deck {
    fn new() -> Self {
        Self {
            ring: Mutex::new(DeckRing::new()),
            space_cv: Condvar::new(),
            epoch: AtomicU64::new(0),
            client_seq: AtomicU64::new(0),
            playing: AtomicBool::new(false),
            active: AtomicBool::new(false),
            ended: AtomicBool::new(false),
            ended_emit: AtomicBool::new(false),
            volume: AtomicU32::new(1.0_f32.to_bits()),
            current_gain: AtomicU32::new(1.0_f32.to_bits()),
            seek_req: AtomicU64::new(u64::MAX),
            active_stream: Mutex::new(None),
            time_bits: AtomicU64::new(0.0_f64.to_bits()),
            dur_bits: AtomicU64::new(0.0_f64.to_bits()),
        }
    }
}

struct Engine {
    app: Mutex<Option<AppHandle>>,
    decks: [Deck; 2],
    selected_device: AtomicU32, // 0 = System Default
    effective_device: AtomicU32,
    output_rate: AtomicU64, // f64 bits
    speed: AtomicU32,       // f32 bits
    vinyl: AtomicBool,
    eq_gains: Mutex<[f32; 10]>,
    eq_version: AtomicU64,
    eq_filter: Mutex<EqFilter>,
    spectrum_tap: Mutex<SpectrumTap>,
    spectrum: [AtomicU32; 6],
    units: Mutex<Option<AudioUnits>>,
    units_ready: AtomicBool,
    auhal_running: AtomicBool,
    last_playing_ms: AtomicU64,
    next_stream_id: AtomicU64,
    streams: Mutex<HashMap<u64, (usize, u64, StreamBuffer)>>,
    pitch_was_active: AtomicBool,
}

struct AudioUnits {
    auhal: *mut c_void,
    time_pitch: *mut c_void,
}

unsafe impl Send for AudioUnits {}
unsafe impl Sync for AudioUnits {}

impl Drop for AudioUnits {
    fn drop(&mut self) {
        unsafe {
            if !self.auhal.is_null() {
                AudioOutputUnitStop(self.auhal);
                AudioUnitUninitialize(self.auhal);
                AudioComponentInstanceDispose(self.auhal);
            }
            if !self.time_pitch.is_null() {
                AudioUnitUninitialize(self.time_pitch);
                AudioComponentInstanceDispose(self.time_pitch);
            }
        }
    }
}

static ENGINE: OnceLock<Arc<Engine>> = OnceLock::new();

fn engine() -> &'static Arc<Engine> {
    ENGINE.get_or_init(|| {
        let rate = 48000.0;
        let e = Arc::new(Engine {
            app: Mutex::new(None),
            decks: [Deck::new(), Deck::new()],
            selected_device: AtomicU32::new(0),
            effective_device: AtomicU32::new(0),
            output_rate: AtomicU64::new(f64::to_bits(rate)),
            speed: AtomicU32::new(1.0_f32.to_bits()),
            vinyl: AtomicBool::new(false),
            eq_gains: Mutex::new([0.0; 10]),
            eq_version: AtomicU64::new(0),
            eq_filter: Mutex::new(EqFilter::new(rate)),
            spectrum_tap: Mutex::new(SpectrumTap::new(rate)),
            spectrum: std::array::from_fn(|_| AtomicU32::new(0.0_f32.to_bits())),
            units: Mutex::new(None),
            units_ready: AtomicBool::new(false),
            auhal_running: AtomicBool::new(false),
            last_playing_ms: AtomicU64::new(0),
            next_stream_id: AtomicU64::new(1),
            streams: Mutex::new(HashMap::new()),
            pitch_was_active: AtomicBool::new(false),
        });
        let bg = Arc::clone(&e);
        std::thread::Builder::new()
            .name("mixtape-audio-events".into())
            .spawn(move || state_loop(bg))
            .ok();
        e
    })
}

pub fn init(app: AppHandle) {
    let e = engine();
    *e.app.lock().unwrap() = Some(app);
    let _ = configure_device(e, 0);
}

pub fn selected_device() -> u32 {
    engine().selected_device.load(Ordering::Relaxed)
}

pub fn set_output_device(device_id: u32) -> Result<(), String> {
    let e = engine();
    if device_id != 0 && !crate::output::is_device_alive(device_id) {
        return Err("That audio device is no longer connected".into());
    }
    configure_device(e, device_id)
}

pub fn on_devices_changed() {
    let Some(e) = ENGINE.get() else { return };
    let sel = e.selected_device.load(Ordering::Relaxed);
    if sel == 0 {
        let def = crate::output::default_output_id();
        if def != 0 && def != e.effective_device.load(Ordering::Relaxed) {
            let _ = configure_device(e, 0);
        }
    } else if !crate::output::is_device_alive(sel) {
        let _ = configure_device(e, 0);
        emit_app(e, "audio-device-lost", ());
    }
}

fn emit_app<S: serde::Serialize + Clone>(e: &Engine, event: &str, payload: S) {
    if let Some(app) = e.app.lock().unwrap().as_ref() {
        let _ = app.emit(event, payload);
    }
}

#[derive(serde::Serialize, Clone)]
struct NativeEvent<'a> {
    slot: usize,
    seq: u64,
    kind: &'a str,
    #[serde(skip_serializing_if = "Option::is_none")]
    duration: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    message: Option<String>,
}

#[derive(serde::Serialize, Clone)]
struct DeckState {
    seq: u64,
    time: f64,
    duration: f64,
    paused: bool,
    ended: bool,
}

#[derive(serde::Serialize, Clone)]
struct NativeState {
    decks: [DeckState; 2],
    spectrum: [f32; 6],
}

fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn should_stop_idle_auhal(any_playing: bool, auhal_running: bool, now: u64, last_playing: u64) -> bool {
    !any_playing && auhal_running && now.saturating_sub(last_playing) > 1500
}

fn state_loop(e: Arc<Engine>) {
    loop {
        let any_playing = e.decks.iter().any(|d| d.playing.load(Ordering::Acquire));
        if any_playing {
            e.last_playing_ms.store(now_ms(), Ordering::Release);
            if !e.auhal_running.load(Ordering::Acquire) {
                let _ = ensure_running(&e);
            }
        } else if should_stop_idle_auhal(
            false,
            e.auhal_running.load(Ordering::Acquire),
            now_ms(),
            e.last_playing_ms.load(Ordering::Acquire),
        ) {
            if let Ok(u) = e.units.try_lock() {
                if let Some(units) = u.as_ref() {
                    let still_idle = should_stop_idle_auhal(
                        e.decks.iter().any(|d| d.playing.load(Ordering::Acquire)),
                        e.auhal_running.load(Ordering::Acquire),
                        now_ms(),
                        e.last_playing_ms.load(Ordering::Acquire),
                    );
                    if still_idle {
                        unsafe { AudioOutputUnitStop(units.auhal) };
                        e.auhal_running.store(false, Ordering::Release);
                    }
                }
            }
        }

        for (slot, d) in e.decks.iter().enumerate() {
            if d.ended_emit.swap(false, Ordering::AcqRel) {
                let seq = d.client_seq.load(Ordering::Acquire);
                emit_app(&e, "native-audio-event", NativeEvent { slot, seq, kind: "ended", duration: None, message: None });
            }
        }

        if any_playing || e.decks.iter().any(|d| d.active.load(Ordering::Relaxed)) {
            let decks = [
                DeckState {
                    seq: e.decks[0].client_seq.load(Ordering::Acquire),
                    time: f64::from_bits(e.decks[0].time_bits.load(Ordering::Relaxed)),
                    duration: f64::from_bits(e.decks[0].dur_bits.load(Ordering::Relaxed)),
                    paused: !e.decks[0].playing.load(Ordering::Relaxed),
                    ended: e.decks[0].ended.load(Ordering::Relaxed),
                },
                DeckState {
                    seq: e.decks[1].client_seq.load(Ordering::Acquire),
                    time: f64::from_bits(e.decks[1].time_bits.load(Ordering::Relaxed)),
                    duration: f64::from_bits(e.decks[1].dur_bits.load(Ordering::Relaxed)),
                    paused: !e.decks[1].playing.load(Ordering::Relaxed),
                    ended: e.decks[1].ended.load(Ordering::Relaxed),
                },
            ];
            let spectrum = if any_playing {
                std::array::from_fn(|i| f32::from_bits(e.spectrum[i].load(Ordering::Relaxed)))
            } else {
                [0.0; 6]
            };
            emit_app(&e, "native-audio-state", NativeState { decks, spectrum });
        }

        std::thread::sleep(std::time::Duration::from_millis(if any_playing { 33 } else { 180 }));
    }
}

fn non_interleaved_stereo(sample_rate: f64) -> AudioStreamBasicDescription {
    AudioStreamBasicDescription {
        sample_rate,
        format_id: kAudioFormatLinearPCM,
        format_flags: kAudioFormatFlagIsFloat | kAudioFormatFlagIsPacked | kAudioFormatFlagIsNonInterleaved,
        bytes_per_packet: 4,
        frames_per_packet: 1,
        bytes_per_frame: 4,
        channels_per_frame: 2,
        bits_per_channel: 32,
        reserved: 0,
    }
}

fn instantiate_unit(unit_type: u32, sub_type: u32) -> Result<*mut c_void, String> {
    let desc = AudioComponentDescription {
        component_type: unit_type,
        component_sub_type: sub_type,
        component_manufacturer: kAudioUnitManufacturer_Apple,
        component_flags: 0,
        component_flags_mask: 0,
    };
    let comp = unsafe { AudioComponentFindNext(std::ptr::null_mut(), &desc) };
    if comp.is_null() {
        return Err("Audio component not found".into());
    }
    let mut unit: *mut c_void = std::ptr::null_mut();
    let st = unsafe { AudioComponentInstanceNew(comp, &mut unit) };
    if st != 0 || unit.is_null() {
        return Err(format!("AudioComponentInstanceNew failed ({st})"));
    }
    Ok(unit)
}

fn ensure_units(e: &Arc<Engine>) -> Result<(), String> {
    let mut guard = e.units.lock().unwrap();
    if guard.is_some() {
        return Ok(());
    }
    let auhal = instantiate_unit(kAudioUnitType_Output, kAudioUnitSubType_HALOutput)?;
    let time_pitch = match instantiate_unit(kAudioUnitType_FormatConverter, kAudioUnitSubType_NewTimePitch) {
        Ok(tp) => tp,
        Err(err) => {
            unsafe { AudioComponentInstanceDispose(auhal) };
            return Err(err);
        }
    };
    let ptr = Arc::as_ptr(e) as *mut c_void;
    unsafe {
        let cb_auhal = AURenderCallbackStruct { input_proc: auhal_render, input_proc_ref_con: ptr };
        let cb_tp = AURenderCallbackStruct { input_proc: time_pitch_input, input_proc_ref_con: ptr };
        let _ = AudioUnitSetProperty(auhal, kAudioUnitProperty_SetRenderCallback, kAudioUnitScope_Input, 0, &cb_auhal as *const _ as *const c_void, std::mem::size_of::<AURenderCallbackStruct>() as u32);
        let _ = AudioUnitSetProperty(time_pitch, kAudioUnitProperty_SetRenderCallback, kAudioUnitScope_Input, 0, &cb_tp as *const _ as *const c_void, std::mem::size_of::<AURenderCallbackStruct>() as u32);
        let max_f = MAX_FRAMES;
        let _ = AudioUnitSetProperty(auhal, kAudioUnitProperty_MaximumFramesPerSlice, kAudioUnitScope_Global, 0, &max_f as *const _ as *const c_void, 4);
        let _ = AudioUnitSetProperty(time_pitch, kAudioUnitProperty_MaximumFramesPerSlice, kAudioUnitScope_Global, 0, &max_f as *const _ as *const c_void, 4);
    }
    *guard = Some(AudioUnits { auhal, time_pitch });
    Ok(())
}

fn configure_device(e: &Arc<Engine>, device_id: u32) -> Result<(), String> {
    ensure_units(e)?;
    let effective = if device_id == 0 { crate::output::default_output_id() } else { device_id };
    if effective == 0 {
        return Err("No macOS output device available".into());
    }
    let rate = crate::output::device_sample_rate(effective).clamp(8000.0, 384000.0);
    let asbd = non_interleaved_stereo(rate);
    let was_running = e.auhal_running.load(Ordering::Relaxed) || e.decks.iter().any(|d| d.playing.load(Ordering::Relaxed));

    let guard = e.units.lock().unwrap();
    let units = guard.as_ref().ok_or("Audio units missing")?;
    e.units_ready.store(false, Ordering::Release);
    unsafe {
        AudioOutputUnitStop(units.auhal);
        e.auhal_running.store(false, Ordering::Release);
        AudioUnitUninitialize(units.auhal);
        AudioUnitUninitialize(units.time_pitch);

        let st_dev = AudioUnitSetProperty(
            units.auhal,
            kAudioOutputUnitProperty_CurrentDevice,
            kAudioUnitScope_Global,
            0,
            &effective as *const u32 as *const c_void,
            4,
        );
        if st_dev != 0 {
            return Err(format!("macOS refused the audio output ({st_dev})"));
        }

        let sz = std::mem::size_of::<AudioStreamBasicDescription>() as u32;
        let _ = AudioUnitSetProperty(units.auhal, kAudioUnitProperty_StreamFormat, kAudioUnitScope_Input, 0, &asbd as *const _ as *const c_void, sz);
        let _ = AudioUnitSetProperty(units.time_pitch, kAudioUnitProperty_StreamFormat, kAudioUnitScope_Input, 0, &asbd as *const _ as *const c_void, sz);
        let _ = AudioUnitSetProperty(units.time_pitch, kAudioUnitProperty_StreamFormat, kAudioUnitScope_Output, 0, &asbd as *const _ as *const c_void, sz);

        let st_tp = AudioUnitInitialize(units.time_pitch);
        if st_tp != 0 {
            return Err(format!("TimePitch init failed ({st_tp})"));
        }
        let st_au = AudioUnitInitialize(units.auhal);
        if st_au != 0 {
            return Err(format!("AUHAL init failed ({st_au})"));
        }
    }
    e.units_ready.store(true, Ordering::Release);

    e.selected_device.store(device_id, Ordering::Relaxed);
    e.effective_device.store(effective, Ordering::Relaxed);
    e.output_rate.store(rate.to_bits(), Ordering::Relaxed);
    if let Ok(mut eq) = e.eq_filter.lock() {
        eq.set_sample_rate(rate);
    }
    if let Ok(mut tap) = e.spectrum_tap.lock() {
        tap.set_sample_rate(rate);
    }

    if was_running || e.decks.iter().any(|d| d.playing.load(Ordering::Acquire)) {
        let st = unsafe { AudioOutputUnitStart(units.auhal) };
        if st == 0 {
            e.last_playing_ms.store(now_ms(), Ordering::Release);
            e.auhal_running.store(true, Ordering::Release);
        }
    }
    Ok(())
}

fn ensure_running(e: &Arc<Engine>) -> Result<(), String> {
    e.last_playing_ms.store(now_ms(), Ordering::Release);
    {
        let guard = e.units.lock().unwrap();
        if guard.is_some() && e.units_ready.load(Ordering::Acquire) && e.auhal_running.load(Ordering::Acquire) {
            e.last_playing_ms.store(now_ms(), Ordering::Release);
            return Ok(());
        }
        if guard.is_none() || !e.units_ready.load(Ordering::Acquire) {
            drop(guard);
            let sel = e.selected_device.load(Ordering::Relaxed);
            if let Err(err) = configure_device(e, sel) {
                if sel == 0 {
                    return Err(err);
                }
                configure_device(e, 0)?;
            }
        }
    }

    let mut guard = e.units.lock().unwrap();
    let units = guard.as_ref().ok_or("Audio units not initialized")?;
    let mut st = unsafe { AudioOutputUnitStart(units.auhal) };
    if st != 0 {
        drop(guard);
        configure_device(e, 0)?;
        guard = e.units.lock().unwrap();
        let units = guard.as_ref().ok_or("Audio units not initialized")?;
        st = unsafe { AudioOutputUnitStart(units.auhal) };
        if st != 0 {
            return Err(format!("AudioOutputUnitStart failed ({st})"));
        }
    }
    e.last_playing_ms.store(now_ms(), Ordering::Release);
    e.auhal_running.store(true, Ordering::Release);
    Ok(())
}

unsafe fn buffer_slices<'a>(io_data: *mut AudioBufferList, frames: usize) -> Option<(&'a mut [f32], &'a mut [f32])> {
    unsafe {
        if io_data.is_null() {
            return None;
        }
        let list = &mut *io_data;
        if list.number_buffers < 2 {
            return None;
        }
        let p0 = list.buffers[0].data as *mut f32;
        let p1 = list.buffers[1].data as *mut f32;
        if p0.is_null() || p1.is_null() {
            return None;
        }
        list.buffers[0].data_byte_size = (frames * 4) as u32;
        list.buffers[1].data_byte_size = (frames * 4) as u32;
        Some((std::slice::from_raw_parts_mut(p0, frames), std::slice::from_raw_parts_mut(p1, frames)))
    }
}

fn hermite(p0: f32, p1: f32, p2: f32, p3: f32, t: f32) -> f32 {
    let c1 = 0.5 * (p2 - p0);
    let c2 = p0 - 2.5 * p1 + 2.0 * p2 - 0.5 * p3;
    let c3 = 0.5 * (p3 - p0) + 1.5 * (p1 - p2);
    ((c3 * t + c2) * t + c1) * t + p1
}

fn mix_decks(e: &Engine, left: &mut [f32], right: &mut [f32], out_rate: f64, pitch_speed: f32) {
    left.fill(0.0);
    right.fill(0.0);
    let frames = left.len();
    for d in &e.decks {
        if !d.playing.load(Ordering::Relaxed) {
            continue;
        }
        // The decoder only holds the ring for a quick copy, so retry briefly instead of dropping this chunk (a click).
        let Some(mut ring) = (0..200).find_map(|_| d.ring.try_lock().ok().or_else(|| { std::hint::spin_loop(); None })) else { continue };
        let mut curr_g = f32::from_bits(d.current_gain.load(Ordering::Relaxed));
        let target_g = f32::from_bits(d.volume.load(Ordering::Relaxed));
        let step_g = if frames > 0 { (target_g - curr_g) / frames as f32 } else { 0.0 };
        let ratio = (ring.src_rate / out_rate) * pitch_speed as f64;
        let mut drained = false;

        for i in 0..frames {
            if !ring.have_sample {
                if ring.buf.len() >= 2 {
                    ring.last_l = ring.buf.pop_front().unwrap();
                    ring.last_r = ring.buf.pop_front().unwrap();
                    (ring.prev_l, ring.prev_r) = (ring.last_l, ring.last_r);
                    if ring.buf.len() >= 2 {
                        ring.curr_l = ring.buf.front().copied().unwrap_or(ring.last_l);
                        ring.curr_r = ring.buf.get(1).copied().unwrap_or(ring.last_r);
                    } else {
                        ring.curr_l = ring.last_l;
                        ring.curr_r = ring.last_r;
                    }
                    ring.have_sample = true;
                } else {
                    if ring.eof_decoded && d.seek_req.load(Ordering::Relaxed) == u64::MAX && d.playing.swap(false, Ordering::Relaxed) {
                        d.ended.store(true, Ordering::Relaxed);
                        d.ended_emit.store(true, Ordering::Release);
                    }
                    break;
                }
            }

            // 4-point Hermite between last and curr: cleaner than a straight line when converting 44.1k to 48k.
            let t = ring.phase as f32;
            let next_l = ring.buf.get(2).copied().unwrap_or(ring.curr_l);
            let next_r = ring.buf.get(3).copied().unwrap_or(ring.curr_r);
            let sl = hermite(ring.prev_l, ring.last_l, ring.curr_l, next_l, t);
            let sr = hermite(ring.prev_r, ring.last_r, ring.curr_r, next_r, t);
            curr_g += step_g;
            left[i] += sl * curr_g;
            right[i] += sr * curr_g;

            ring.phase += ratio;
            ring.played_src_frames += ratio;
            while ring.phase >= 1.0 {
                ring.phase -= 1.0;
                if ring.buf.len() >= 2 {
                    (ring.prev_l, ring.prev_r) = (ring.last_l, ring.last_r);
                    ring.last_l = ring.buf.pop_front().unwrap();
                    ring.last_r = ring.buf.pop_front().unwrap();
                    ring.curr_l = ring.buf.front().copied().unwrap_or(ring.last_l);
                    ring.curr_r = ring.buf.get(1).copied().unwrap_or(ring.last_r);
                    drained = true;
                } else {
                    ring.have_sample = false;
                    if ring.eof_decoded && d.seek_req.load(Ordering::Relaxed) == u64::MAX && d.playing.swap(false, Ordering::Relaxed) {
                        d.ended.store(true, Ordering::Relaxed);
                        d.ended_emit.store(true, Ordering::Release);
                    }
                    break;
                }
            }
        }
        d.current_gain.store(target_g.to_bits(), Ordering::Relaxed);
        let secs = ring.played_src_frames / ring.src_rate;
        d.time_bits.store(secs.to_bits(), Ordering::Relaxed);
        if drained {
            d.space_cv.notify_one();
        }
    }
}

unsafe extern "C" fn time_pitch_input(
    in_ref_con: *mut c_void,
    _io_action_flags: *mut u32,
    _in_time_stamp: *const AudioTimeStamp,
    _in_bus_number: u32,
    in_number_frames: u32,
    io_data: *mut AudioBufferList,
) -> i32 {
    unsafe {
        let e = &*(in_ref_con as *const Engine);
        let frames = in_number_frames as usize;
        let Some((left, right)) = buffer_slices(io_data, frames) else {
            return -50;
        };
        let out_rate = f64::from_bits(e.output_rate.load(Ordering::Relaxed));
        mix_decks(e, left, right, out_rate, 1.0);
        0
    }
}

unsafe extern "C" fn auhal_render(
    in_ref_con: *mut c_void,
    io_action_flags: *mut u32,
    in_time_stamp: *const AudioTimeStamp,
    _in_bus_number: u32,
    in_number_frames: u32,
    io_data: *mut AudioBufferList,
) -> i32 {
    unsafe {
        let e = &*(in_ref_con as *const Engine);
        let frames = (in_number_frames as usize).min(MAX_FRAMES as usize);
        if io_data.is_null() {
            return -50;
        }

        let speed = f32::from_bits(e.speed.load(Ordering::Relaxed));
        let vinyl = e.vinyl.load(Ordering::Relaxed);
        let out_rate = f64::from_bits(e.output_rate.load(Ordering::Relaxed));
        let use_pitch_unit = !vinyl && (speed - 1.0).abs() > 0.001;

        if use_pitch_unit {
            let mut rendered = false;
            if let Ok(u) = e.units.try_lock() {
                if let Some(units) = u.as_ref() {
                    AudioUnitSetParameter(units.time_pitch, kNewTimePitchParam_Rate, kAudioUnitScope_Global, 0, speed, 0);
                    AudioUnitSetParameter(units.time_pitch, kNewTimePitchParam_Pitch, kAudioUnitScope_Global, 0, 0.0, 0);
                    e.pitch_was_active.store(true, Ordering::Relaxed);
                    rendered = AudioUnitRender(units.time_pitch, io_action_flags, in_time_stamp, 0, frames as u32, io_data) == 0;
                }
            }
            if !rendered {
                let Some((left, right)) = buffer_slices(io_data, frames) else {
                    return -50;
                };
                mix_decks(e, left, right, out_rate, 1.0);
            }
        } else {
            if e.pitch_was_active.swap(false, Ordering::Relaxed) {
                if let Ok(u) = e.units.try_lock() {
                    if let Some(units) = u.as_ref() {
                        AudioUnitReset(units.time_pitch, kAudioUnitScope_Global, 0);
                    }
                }
            }
            let Some((left, right)) = buffer_slices(io_data, frames) else {
                return -50;
            };
            mix_decks(e, left, right, out_rate, if vinyl { speed } else { 1.0 });
        }

        // Re-fetch output buffers after AudioUnitRender in case NewTimePitch rewrote io_data pointers.
        let Some((left, right)) = buffer_slices(io_data, frames) else {
            return 0;
        };
        if let Ok(mut eq) = e.eq_filter.try_lock() {
            let ver = e.eq_version.load(Ordering::Acquire);
            if eq.version != ver {
                if let Ok(gains) = e.eq_gains.try_lock() {
                    eq.set_gains(*gains);
                    eq.version = ver;
                }
            }
            eq.process(left, right);
        }
        if let Ok(mut tap) = e.spectrum_tap.try_lock() {
            tap.analyze(left, right, &e.spectrum);
        }
        0
    }
}

fn to_interleaved_stereo(buf: &AudioBufferRef<'_>, out: &mut Vec<f32>) {
    out.clear();
    let frames = buf.frames();
    let ch = buf.spec().channels.count();
    out.reserve(frames * 2);
    macro_rules! push_samples {
        ($b:expr) => {{
            if ch == 1 {
                for &s in $b.chan(0) {
                    let v = f32::from_sample(s);
                    out.push(v);
                    out.push(v);
                }
            } else {
                let l = $b.chan(0);
                let r = $b.chan(1);
                for i in 0..frames {
                    out.push(f32::from_sample(l[i]));
                    out.push(f32::from_sample(r[i]));
                }
            }
        }};
    }
    match buf {
        AudioBufferRef::F32(b) => push_samples!(b),
        AudioBufferRef::F64(b) => push_samples!(b),
        AudioBufferRef::S32(b) => push_samples!(b),
        AudioBufferRef::S24(b) => push_samples!(b),
        AudioBufferRef::S16(b) => push_samples!(b),
        AudioBufferRef::S8(b) => push_samples!(b),
        AudioBufferRef::U32(b) => push_samples!(b),
        AudioBufferRef::U24(b) => push_samples!(b),
        AudioBufferRef::U16(b) => push_samples!(b),
        AudioBufferRef::U8(b) => push_samples!(b),
    }
}

enum PacketDecoder {
    Symphonia(Box<dyn symphonia::core::codecs::Decoder>),
    Opus(OpusDecoder),
}

impl PacketDecoder {
    fn from_params(params: &CodecParameters) -> Result<Self, String> {
        if params.codec == CODEC_TYPE_OPUS {
            let ch = params
                .channels
                .or_else(|| params.channel_layout.map(|l| l.into_channels()))
                .map(|c| c.count() as u32)
                .unwrap_or(2);
            return OpusDecoder::new(ch).map(PacketDecoder::Opus).map_err(|s| format!("Opus init failed ({s})"));
        }
        symphonia::default::get_codecs()
            .make(params, &DecoderOptions::default())
            .map(PacketDecoder::Symphonia)
            .map_err(|e| format!("Decoder init failed: {e}"))
    }

    fn reset(&mut self) {
        match self {
            PacketDecoder::Symphonia(d) => d.reset(),
            PacketDecoder::Opus(d) => d.reset(),
        }
    }
}

fn hint_from_mime_or_path(mime: &str, path: Option<&Path>) -> Hint {
    let mut hint = Hint::new();
    let m = mime.to_ascii_lowercase();
    if !m.is_empty() {
        hint.mime_type(m.split(';').next().unwrap_or(&m).trim());
        if m.contains("webm") {
            hint.with_extension("webm");
        } else if m.contains("mp4") || m.contains("m4a") {
            hint.with_extension("mp4");
        } else if m.contains("mpeg") || m.contains("mp3") {
            hint.with_extension("mp3");
        } else if m.contains("ogg") || m.contains("opus") {
            hint.with_extension("ogg");
        } else if m.contains("flac") {
            hint.with_extension("flac");
        } else if m.contains("wav") {
            hint.with_extension("wav");
        }
    }
    if let Some(ext) = path.and_then(|p| p.extension()).and_then(|e| e.to_str()) {
        hint.with_extension(ext);
    }
    hint
}

fn ts_secs(tb: Option<TimeBase>, ts: u64) -> Option<f64> {
    tb.map(|tb| {
        let t = tb.calc_time(ts);
        t.seconds as f64 + t.frac
    })
}

fn warm_packet(decoder: &mut PacketDecoder, packet: &Packet) {
    match decoder {
        PacketDecoder::Opus(op) => {
            let _ = op.decode_packet(packet.buf());
        }
        PacketDecoder::Symphonia(dec) => {
            if let Err(SymphoniaError::ResetRequired) = dec.decode(packet) {
                dec.reset();
            }
        }
    }
}

/// Advances a non-seekable (or keyframe-coarse) demuxer to the first packet at or past `target` seconds,
/// warming codec state on the final ~120 ms so the first output packet decodes cleanly without clock drift.
fn fast_forward_to(
    format: &mut dyn FormatReader,
    decoder: &mut PacketDecoder,
    track_id: u32,
    time_base: Option<TimeBase>,
    target: f64,
    should_abort: impl Fn() -> bool,
) -> Result<Option<(Packet, f64)>, ()> {
    loop {
        if should_abort() {
            return Err(());
        }
        match format.next_packet() {
            Ok(packet) => {
                if packet.track_id() != track_id {
                    continue;
                }
                match ts_secs(time_base, packet.ts()) {
                    Some(s) if s + 0.005 >= target => return Ok(Some((packet, s))),
                    Some(s) => {
                        if target - s <= 0.12 {
                            warm_packet(decoder, &packet);
                        }
                    }
                    None => return Ok(Some((packet, 0.0))),
                }
            }
            Err(SymphoniaError::ResetRequired) => decoder.reset(),
            Err(SymphoniaError::IoError(ref io)) if io.kind() == std::io::ErrorKind::UnexpectedEof => return Ok(None),
            Err(_) => return Err(()),
        }
    }
}

fn spawn_decoder(
    e: Arc<Engine>,
    slot: usize,
    generation: u64,
    seq: u64,
    source: Box<dyn MediaSource>,
    stream_buf: Option<StreamBuffer>,
    hint: Hint,
    hinted_duration: Option<f64>,
    start: f64,
    autoplay: bool,
) {
    std::thread::Builder::new()
        .name(format!("mixtape-decode-{slot}"))
        .spawn(move || {
            let mss = MediaSourceStream::new(source, Default::default());
            let probed = match symphonia::default::get_probe().format(&hint, mss, &FormatOptions { enable_gapless: true, ..Default::default() }, &MetadataOptions::default()) {
                Ok(p) => p,
                Err(err) => {
                    if e.decks[slot].epoch.load(Ordering::Acquire) == generation {
                        emit_app(&e, "native-audio-event", NativeEvent { slot, seq, kind: "error", duration: None, message: Some(format!("Format probe failed: {err}")) });
                    }
                    return;
                }
            };
            let mut format = probed.format;
            let Some(track) = format.tracks().iter().find(|t| t.codec_params.codec != symphonia::core::codecs::CODEC_TYPE_NULL).cloned() else {
                if e.decks[slot].epoch.load(Ordering::Acquire) == generation {
                    emit_app(&e, "native-audio-event", NativeEvent { slot, seq, kind: "error", duration: None, message: Some("No audio track found".into()) });
                }
                return;
            };
            let track_id = track.id;
            let src_rate = if track.codec_params.codec == CODEC_TYPE_OPUS {
                48000.0
            } else {
                track.codec_params.sample_rate.unwrap_or(48000) as f64
            };
            let duration = track
                .codec_params
                .n_frames
                .and_then(|n| track.codec_params.time_base.map(|tb| {
                    let t = tb.calc_time(n);
                    t.seconds as f64 + t.frac
                }))
                .or(hinted_duration)
                .unwrap_or(0.0);

            let mut decoder = match PacketDecoder::from_params(&track.codec_params) {
                Ok(d) => d,
                Err(msg) => {
                    if e.decks[slot].epoch.load(Ordering::Acquire) == generation {
                        emit_app(&e, "native-audio-event", NativeEvent { slot, seq, kind: "error", duration: None, message: Some(msg) });
                    }
                    return;
                }
            };

            let deck = &e.decks[slot];
            if deck.epoch.load(Ordering::Acquire) != generation {
                return;
            }
            {
                let mut ring = deck.ring.lock().unwrap();
                ring.reset(src_rate, 0.0);
                ring.duration_secs = duration;
            }
            deck.time_bits.store(0.0_f64.to_bits(), Ordering::Relaxed);
            deck.dur_bits.store(duration.to_bits(), Ordering::Relaxed);
            deck.ended.store(false, Ordering::Relaxed);
            deck.ended_emit.store(false, Ordering::Relaxed);

            let time_base = track.codec_params.time_base;
            let mut first_packet: Option<Packet> = None;
            let mut last_pkt_secs = 0.0_f64;
            let mut sync_clock = true;
            if start > 0.05 {
                match format.seek(SeekMode::Accurate, SeekTo::Time { time: Time::from(start), track_id: Some(track_id) }) {
                    Ok(seeked) => {
                        let mut exact = ts_secs(time_base, seeked.actual_ts).unwrap_or(start);
                        if start - exact > 0.08 && start - exact <= 15.0 {
                            match fast_forward_to(&mut *format, &mut decoder, track_id, time_base, start, || deck.epoch.load(Ordering::Acquire) != generation) {
                                Ok(Some((pkt, s))) => {
                                    first_packet = Some(pkt);
                                    exact = s;
                                    sync_clock = false;
                                }
                                Ok(None) => {}
                                Err(()) => {
                                    if deck.epoch.load(Ordering::Acquire) != generation {
                                        return;
                                    }
                                }
                            }
                        }
                        last_pkt_secs = exact;
                        deck.ring.lock().unwrap().reset(src_rate, exact);
                        deck.time_bits.store(exact.to_bits(), Ordering::Relaxed);
                    }
                    Err(_) => {
                        match fast_forward_to(&mut *format, &mut decoder, track_id, time_base, start, || deck.epoch.load(Ordering::Acquire) != generation) {
                            Ok(Some((pkt, s))) => {
                                first_packet = Some(pkt);
                                last_pkt_secs = s;
                                sync_clock = false;
                                deck.ring.lock().unwrap().reset(src_rate, s);
                                deck.time_bits.store(s.to_bits(), Ordering::Relaxed);
                            }
                            Ok(None) => {
                                deck.ring.lock().unwrap().eof_decoded = true;
                            }
                            Err(()) => {
                                if deck.epoch.load(Ordering::Acquire) != generation {
                                    return;
                                }
                            }
                        }
                    }
                }
            }

            if autoplay {
                if deck.epoch.load(Ordering::Acquire) != generation {
                    return;
                }
                e.last_playing_ms.store(now_ms(), Ordering::Release);
                deck.playing.store(true, Ordering::Release);
                if let Err(msg) = ensure_running(&e) {
                    deck.playing.store(false, Ordering::Release);
                    if deck.epoch.load(Ordering::Acquire) == generation {
                        emit_app(&e, "native-audio-event", NativeEvent { slot, seq, kind: "error", duration: None, message: Some(msg) });
                    }
                    return;
                }
                if deck.epoch.load(Ordering::Acquire) != generation {
                    deck.playing.store(false, Ordering::Release);
                    return;
                }
                emit_app(&e, "native-audio-event", NativeEvent { slot, seq, kind: "loadedmetadata", duration: (duration > 0.0).then_some(duration), message: None });
                emit_app(&e, "native-audio-event", NativeEvent { slot, seq, kind: "playing", duration: None, message: None });
            } else {
                emit_app(&e, "native-audio-event", NativeEvent { slot, seq, kind: "loadedmetadata", duration: (duration > 0.0).then_some(duration), message: None });
            }

            let max_ring_samples = (src_rate as usize) * 2 * RING_SECS;
            let mut scratch = Vec::new();
            let mut decoded_any = false;
            let mut consecutive_decode_errs = 0u32;
            let mut pending_seek: Option<f64> = None;
            while deck.epoch.load(Ordering::Acquire) == generation {
                let req_bits = deck.seek_req.swap(u64::MAX, Ordering::AcqRel);
                let target = if req_bits != u64::MAX {
                    pending_seek = None;
                    Some(f64::from_bits(req_bits).max(0.0))
                } else if pending_seek.is_some() && stream_buf.as_ref().is_none_or(|b| b.is_eof()) {
                    pending_seek.take()
                } else {
                    None
                };
                if let Some(target) = target {
                    match format.seek(SeekMode::Accurate, SeekTo::Time { time: Time::from(target), track_id: Some(track_id) }) {
                        Ok(s) => {
                            decoder.reset();
                            first_packet = None;
                            let mut actual = ts_secs(time_base, s.actual_ts).unwrap_or(target);
                            sync_clock = true;
                            if target - actual > 0.08 && target - actual <= 15.0 {
                                if let Ok(Some((pkt, secs))) = fast_forward_to(
                                    &mut *format,
                                    &mut decoder,
                                    track_id,
                                    time_base,
                                    target,
                                    || deck.epoch.load(Ordering::Acquire) != generation || deck.seek_req.load(Ordering::Relaxed) != u64::MAX,
                                ) {
                                    first_packet = Some(pkt);
                                    actual = secs;
                                    sync_clock = false;
                                }
                            }
                            last_pkt_secs = actual;
                            let mut ring = deck.ring.lock().unwrap();
                            ring.reset(src_rate, actual);
                            drop(ring);
                            deck.ended.store(false, Ordering::Relaxed);
                            deck.ended_emit.store(false, Ordering::Relaxed);
                            deck.time_bits.store(actual.to_bits(), Ordering::Relaxed);
                            emit_app(&e, "native-audio-event", NativeEvent { slot, seq, kind: "seeked", duration: None, message: None });
                        }
                        Err(_) if target >= last_pkt_secs - 0.05 => {
                            first_packet = None;
                            match fast_forward_to(
                                &mut *format,
                                &mut decoder,
                                track_id,
                                time_base,
                                target,
                                || deck.epoch.load(Ordering::Acquire) != generation || deck.seek_req.load(Ordering::Relaxed) != u64::MAX,
                            ) {
                                Ok(Some((pkt, secs))) => {
                                    first_packet = Some(pkt);
                                    last_pkt_secs = secs;
                                    sync_clock = false;
                                    let mut ring = deck.ring.lock().unwrap();
                                    ring.reset(src_rate, secs);
                                    drop(ring);
                                    deck.ended.store(false, Ordering::Relaxed);
                                    deck.ended_emit.store(false, Ordering::Relaxed);
                                    deck.time_bits.store(secs.to_bits(), Ordering::Relaxed);
                                    emit_app(&e, "native-audio-event", NativeEvent { slot, seq, kind: "seeked", duration: None, message: None });
                                }
                                Ok(None) => {
                                    deck.ring.lock().unwrap().eof_decoded = true;
                                    let cur = {
                                        let r = deck.ring.lock().unwrap();
                                        r.played_src_frames / r.src_rate
                                    };
                                    deck.time_bits.store(cur.to_bits(), Ordering::Relaxed);
                                    emit_app(&e, "native-audio-event", NativeEvent { slot, seq, kind: "seeked", duration: None, message: None });
                                }
                                Err(()) => continue,
                            }
                        }
                        Err(_) => {
                            // Stream is not seekable yet for a backward seek; defer until EOF arrives and keep the clock truthful.
                            pending_seek = Some(target);
                            let cur = {
                                let r = deck.ring.lock().unwrap();
                                r.played_src_frames / r.src_rate
                            };
                            deck.time_bits.store(cur.to_bits(), Ordering::Relaxed);
                        }
                    }
                }

                let packet = if let Some(pkt) = first_packet.take() {
                    pkt
                } else {
                    match format.next_packet() {
                        Ok(p) => p,
                        Err(SymphoniaError::IoError(ref io)) if io.kind() == std::io::ErrorKind::UnexpectedEof => {
                            deck.ring.lock().unwrap().eof_decoded = true;
                            // Stay alive in case the user seeks backward after decoding reached EOF.
                            while deck.epoch.load(Ordering::Acquire) == generation
                                && deck.seek_req.load(Ordering::Relaxed) == u64::MAX
                                && !(pending_seek.is_some() && stream_buf.as_ref().is_none_or(|b| b.is_eof()))
                            {
                                std::thread::sleep(std::time::Duration::from_millis(60));
                            }
                            continue;
                        }
                        Err(SymphoniaError::ResetRequired) => {
                            decoder.reset();
                            continue;
                        }
                        Err(SymphoniaError::IoError(ref io)) if io.kind() == std::io::ErrorKind::Interrupted => return,
                        Err(err) => {
                            if !decoded_any && deck.epoch.load(Ordering::Acquire) == generation {
                                deck.playing.store(false, Ordering::Release);
                                emit_app(&e, "native-audio-event", NativeEvent { slot, seq, kind: "error", duration: None, message: Some(format!("Stream read failed: {err}")) });
                            } else {
                                deck.ring.lock().unwrap().eof_decoded = true;
                            }
                            break;
                        }
                    }
                };

                if packet.track_id() != track_id {
                    continue;
                }
                let pkt_secs = ts_secs(time_base, packet.ts());
                if let Some(s) = pkt_secs {
                    last_pkt_secs = s;
                }

                match &mut decoder {
                    PacketDecoder::Opus(op) => {
                        match op.decode_packet(packet.buf()) {
                            Ok(samples) => {
                                scratch = samples;
                                consecutive_decode_errs = 0;
                            }
                            Err(status) => {
                                consecutive_decode_errs += 1;
                                if !decoded_any && consecutive_decode_errs >= 32 {
                                    if deck.epoch.load(Ordering::Acquire) == generation {
                                        deck.playing.store(false, Ordering::Release);
                                        emit_app(&e, "native-audio-event", NativeEvent { slot, seq, kind: "error", duration: None, message: Some(format!("Opus decode failed ({status})")) });
                                    }
                                    break;
                                }
                                continue;
                            }
                        }
                    }
                    PacketDecoder::Symphonia(dec) => match dec.decode(&packet) {
                        Ok(decoded) => {
                            to_interleaved_stereo(&decoded, &mut scratch);
                            consecutive_decode_errs = 0;
                        }
                        Err(SymphoniaError::DecodeError(msg)) => {
                            consecutive_decode_errs += 1;
                            if !decoded_any && consecutive_decode_errs >= 32 {
                                if deck.epoch.load(Ordering::Acquire) == generation {
                                    deck.playing.store(false, Ordering::Release);
                                    emit_app(&e, "native-audio-event", NativeEvent { slot, seq, kind: "error", duration: None, message: Some(format!("Audio decode failed: {msg}")) });
                                }
                                break;
                            }
                            continue;
                        }
                        Err(SymphoniaError::ResetRequired) => {
                            dec.reset();
                            continue;
                        }
                        Err(err) => {
                            if !decoded_any && deck.epoch.load(Ordering::Acquire) == generation {
                                deck.playing.store(false, Ordering::Release);
                                emit_app(&e, "native-audio-event", NativeEvent { slot, seq, kind: "error", duration: None, message: Some(format!("Audio decode failed: {err}")) });
                            } else {
                                deck.ring.lock().unwrap().eof_decoded = true;
                            }
                            break;
                        }
                    },
                }

                if scratch.is_empty() {
                    continue;
                }
                decoded_any = true;
                let mut ring = deck.ring.lock().unwrap();
                while ring.buf.len() >= max_ring_samples && deck.epoch.load(Ordering::Acquire) == generation && deck.seek_req.load(Ordering::Relaxed) == u64::MAX {
                    ring = deck.space_cv.wait_timeout(ring, std::time::Duration::from_millis(40)).unwrap().0;
                }
                if deck.epoch.load(Ordering::Acquire) != generation {
                    return;
                }
                if deck.seek_req.load(Ordering::Relaxed) == u64::MAX {
                    if sync_clock {
                        sync_clock = false;
                        if let Some(s) = pkt_secs {
                            let cur = ring.played_src_frames / ring.src_rate;
                            if ring.buf.is_empty() && !ring.have_sample && (s - cur).abs() > 0.05 {
                                ring.played_src_frames = s.max(0.0) * ring.src_rate;
                                deck.time_bits.store(s.max(0.0).to_bits(), Ordering::Relaxed);
                            }
                        }
                    }
                    ring.buf.extend(scratch.iter().copied());
                }
            }
        })
        .ok();
}

fn prepare_slot(e: &Engine, slot: usize, seq: u64) -> Result<u64, String> {
    if slot >= 2 {
        return Err("Invalid deck slot".into());
    }
    let deck = &e.decks[slot];
    let next_gen = deck.epoch.fetch_add(1, Ordering::AcqRel) + 1;
    deck.client_seq.store(seq, Ordering::Release);
    deck.playing.store(false, Ordering::Relaxed);
    deck.active.store(true, Ordering::Relaxed);
    deck.ended.store(false, Ordering::Relaxed);
    deck.ended_emit.store(false, Ordering::Relaxed);
    deck.seek_req.store(u64::MAX, Ordering::Relaxed);
    deck.time_bits.store(0.0_f64.to_bits(), Ordering::Relaxed);
    deck.dur_bits.store(0.0_f64.to_bits(), Ordering::Relaxed);
    if let Some(prev) = deck.active_stream.lock().unwrap().take() {
        prev.abort();
    }
    deck.space_cv.notify_all();
    deck.ring.lock().unwrap().reset(48000.0, 0.0);
    Ok(next_gen)
}

#[tauri::command]
pub fn audio_stream_open(slot: usize, mime: String, size: Option<u64>, duration: Option<f64>, start: f64, autoplay: bool, seq: Option<u64>) -> Result<u64, String> {
    let e = engine();
    let client_seq = seq.unwrap_or(0);
    let epoch = prepare_slot(e, slot, client_seq)?;
    let buf = StreamBuffer::new(size);
    *e.decks[slot].active_stream.lock().unwrap() = Some(buf.clone());
    let id = e.next_stream_id.fetch_add(1, Ordering::Relaxed);
    e.streams.lock().unwrap().insert(id, (slot, epoch, buf.clone()));
    let hint = hint_from_mime_or_path(&mime, None);
    let buf_ref = buf.clone();
    spawn_decoder(Arc::clone(e), slot, epoch, client_seq, Box::new(buf), Some(buf_ref), hint, duration, start, autoplay);
    Ok(id)
}

#[tauri::command]
pub fn audio_stream_chunk(request: Request<'_>) -> Result<(), String> {
    let stream_id: u64 = request.headers().get("x-stream").and_then(|v| v.to_str().ok()).and_then(|s| s.parse().ok()).ok_or("bad x-stream")?;
    let index: usize = request.headers().get("x-index").and_then(|v| v.to_str().ok()).and_then(|s| s.parse().ok()).ok_or("bad x-index")?;
    let InvokeBody::Raw(bytes) = request.body() else { return Err("expected raw chunk bytes".into()) };
    let e = engine();
    if let Some((_, _, buf)) = e.streams.lock().unwrap().get(&stream_id).cloned() {
        buf.push_chunk(index, bytes.clone());
    }
    Ok(())
}

#[tauri::command]
pub fn audio_stream_end(id: u64) -> Result<(), String> {
    if let Some((_, _, buf)) = engine().streams.lock().unwrap().remove(&id) {
        buf.finish();
    }
    Ok(())
}

#[tauri::command]
pub fn audio_stream_abort(id: u64) -> Result<(), String> {
    if let Some((_, _, buf)) = engine().streams.lock().unwrap().remove(&id) {
        buf.abort();
    }
    Ok(())
}

#[tauri::command]
pub fn audio_load_file(slot: usize, path: String, start: f64, autoplay: bool, seq: Option<u64>) -> Result<f64, String> {
    let p = Path::new(&path);
    if !p.is_file() {
        return Err("Audio file not found".into());
    }
    let file = File::open(p).map_err(|e| e.to_string())?;
    let e = engine();
    let client_seq = seq.unwrap_or(0);
    let epoch = prepare_slot(e, slot, client_seq)?;
    let hint = hint_from_mime_or_path("", Some(p));
    spawn_decoder(Arc::clone(e), slot, epoch, client_seq, Box::new(file), None, hint, None, start, autoplay);
    Ok(0.0)
}

#[tauri::command]
pub fn audio_play(slot: usize) -> Result<(), String> {
    if slot >= 2 {
        return Err("Invalid deck slot".into());
    }
    let e = engine();
    let d = &e.decks[slot];
    e.last_playing_ms.store(now_ms(), Ordering::Release);
    if d.ended.swap(false, Ordering::AcqRel) {
        d.seek_req.store(0.0_f64.to_bits(), Ordering::Release);
    }
    d.playing.store(true, Ordering::Release);
    if let Err(err) = ensure_running(e) {
        d.playing.store(false, Ordering::Release);
        return Err(err);
    }
    Ok(())
}

#[tauri::command]
pub fn audio_pause(slot: usize) -> Result<(), String> {
    if slot >= 2 {
        return Err("Invalid deck slot".into());
    }
    engine().decks[slot].playing.store(false, Ordering::Relaxed);
    Ok(())
}

#[tauri::command]
pub fn audio_stop(slot: usize) -> Result<(), String> {
    if slot >= 2 {
        return Err("Invalid deck slot".into());
    }
    let e = engine();
    let d = &e.decks[slot];
    d.epoch.fetch_add(1, Ordering::AcqRel);
    d.playing.store(false, Ordering::Relaxed);
    d.active.store(false, Ordering::Relaxed);
    d.ended.store(false, Ordering::Relaxed);
    d.ended_emit.store(false, Ordering::Relaxed);
    d.time_bits.store(0.0_f64.to_bits(), Ordering::Relaxed);
    d.dur_bits.store(0.0_f64.to_bits(), Ordering::Relaxed);
    if let Some(prev) = d.active_stream.lock().unwrap().take() {
        prev.abort();
    }
    d.space_cv.notify_all();
    d.ring.lock().unwrap().reset(48000.0, 0.0);
    Ok(())
}

#[tauri::command]
pub fn audio_seek(slot: usize, secs: f64) -> Result<(), String> {
    if slot >= 2 {
        return Err("Invalid deck slot".into());
    }
    let e = engine();
    let d = &e.decks[slot];
    let clamped = secs.max(0.0);
    let dur = f64::from_bits(d.dur_bits.load(Ordering::Relaxed));
    if dur > 0.0 && clamped >= dur - 0.05 {
        d.playing.store(false, Ordering::Relaxed);
        d.seek_req.store(u64::MAX, Ordering::Release);
        d.time_bits.store(dur.to_bits(), Ordering::Relaxed);
        {
            let mut ring = d.ring.lock().unwrap();
            ring.buf.clear();
            ring.have_sample = false;
            ring.eof_decoded = true;
        }
        d.space_cv.notify_all();
        if !d.ended.swap(true, Ordering::AcqRel) {
            let seq = d.client_seq.load(Ordering::Acquire);
            emit_app(e, "native-audio-event", NativeEvent { slot, seq, kind: "ended", duration: None, message: None });
        }
        return Ok(());
    }
    d.time_bits.store(clamped.to_bits(), Ordering::Relaxed);
    d.seek_req.store(clamped.to_bits(), Ordering::Release);
    d.space_cv.notify_all();
    Ok(())
}

#[tauri::command]
pub fn audio_set_volume(slot: usize, volume: f32) -> Result<(), String> {
    if slot >= 2 {
        return Err("Invalid deck slot".into());
    }
    engine().decks[slot].volume.store(volume.clamp(0.0, 1.0).to_bits(), Ordering::Relaxed);
    Ok(())
}

#[tauri::command]
pub fn audio_set_eq(eq: Vec<f32>) -> Result<(), String> {
    let e = engine();
    let mut gains = [0.0f32; 10];
    for (i, v) in eq.iter().take(10).enumerate() {
        gains[i] = v.clamp(-12.0, 12.0);
    }
    *e.eq_gains.lock().unwrap() = gains;
    e.eq_version.fetch_add(1, Ordering::Release);
    Ok(())
}

#[tauri::command]
pub fn audio_set_speed(speed: f32, vinyl: bool) -> Result<(), String> {
    let e = engine();
    e.speed.store(speed.clamp(0.5, 2.0).to_bits(), Ordering::Relaxed);
    e.vinyl.store(vinyl, Ordering::Relaxed);
    Ok(())
}

/// Decodes a song container (WebM/Opus, MP4/AAC, MP3, FLAC, WAV) into interleaved stereo f32 samples and sample rate (up to 20 min).
fn decode_stereo_frames(bytes: Vec<u8>) -> Result<(u32, Vec<f32>), String> {
    let mss = MediaSourceStream::new(Box::new(std::io::Cursor::new(bytes)), Default::default());
    let probed = symphonia::default::get_probe()
        .format(&Hint::new(), mss, &FormatOptions { enable_gapless: true, ..Default::default() }, &MetadataOptions::default())
        .map_err(|e| format!("Format probe failed: {e}"))?;
    let mut format = probed.format;
    let Some(track) = format.tracks().iter().find(|t| t.codec_params.codec != symphonia::core::codecs::CODEC_TYPE_NULL).cloned() else {
        return Err("No audio track found".into());
    };
    let track_id = track.id;
    let src_rate = if track.codec_params.codec == CODEC_TYPE_OPUS {
        48_000
    } else {
        track.codec_params.sample_rate.unwrap_or(48_000)
    };
    let mut decoder = PacketDecoder::from_params(&track.codec_params)?;
    let max_samples = (src_rate as usize) * 1200 * 2;
    let mut stereo = Vec::new();
    let mut scratch = Vec::new();
    loop {
        if stereo.len() >= max_samples {
            break;
        }
        let packet = match format.next_packet() {
            Ok(p) => p,
            Err(SymphoniaError::IoError(ref io)) if io.kind() == std::io::ErrorKind::UnexpectedEof => break,
            Err(SymphoniaError::ResetRequired) => {
                decoder.reset();
                continue;
            }
            Err(_) => break,
        };
        if packet.track_id() != track_id {
            continue;
        }
        match &mut decoder {
            PacketDecoder::Opus(op) => match op.decode_packet(packet.buf()) {
                Ok(samples) => scratch = samples,
                Err(_) => continue,
            },
            PacketDecoder::Symphonia(dec) => match dec.decode(&packet) {
                Ok(decoded) => to_interleaved_stereo(&decoded, &mut scratch),
                Err(SymphoniaError::DecodeError(_)) => continue,
                Err(SymphoniaError::ResetRequired) => {
                    dec.reset();
                    continue;
                }
                Err(_) => break,
            },
        }
        let take = scratch.len().min(max_samples - stereo.len()) & !1;
        stereo.extend_from_slice(&scratch[..take]);
    }
    if stereo.is_empty() {
        return Err("No audio samples decoded".into());
    }
    Ok((src_rate, stereo))
}

/// Decodes a song container (WebM/Opus, MP4/AAC, MP3, FLAC, WAV) into 16 kHz mono f32 samples (up to 20 min).
fn decode_mono16k(bytes: Vec<u8>) -> Result<Vec<f32>, String> {
    const TARGET_RATE: f64 = 16_000.0;
    const MAX_OUT: usize = 16_000 * 1200;
    let (src_rate_u32, stereo) = decode_stereo_frames(bytes)?;
    let src_rate = src_rate_u32 as f64;
    let mut mono: Vec<f32> = stereo.chunks_exact(2).map(|f| 0.5 * (f[0] + f[1])).collect();
    if (src_rate - TARGET_RATE).abs() < 1.0 {
        mono.truncate(MAX_OUT);
        return Ok(mono);
    }
    let ratio = src_rate / TARGET_RATE;
    let out_len = ((mono.len() as f64 / ratio) as usize).min(MAX_OUT).max(1);
    let mut out = Vec::with_capacity(out_len);
    if ratio > 1.0 {
        for i in 0..out_len {
            let a = (i as f64 * ratio) as usize;
            let b = (((i + 1) as f64 * ratio) as usize).min(mono.len()).max(a + 1);
            let sum: f32 = mono[a..b].iter().sum();
            out.push(sum / (b - a) as f32);
        }
    } else {
        for i in 0..out_len {
            let pos = i as f64 * ratio;
            let a = (pos as usize).min(mono.len() - 1);
            let b = (a + 1).min(mono.len() - 1);
            let t = (pos - a as f64) as f32;
            out.push(mono[a] * (1.0 - t) + mono[b] * t);
        }
    }
    Ok(out)
}

/// Decodes any supported audio container into a 16-bit stereo PCM WAV buffer for Web Audio (WKWebView lacks WebM/Opus decodeAudioData).
fn decode_stereo_wav(bytes: Vec<u8>) -> Result<Vec<u8>, String> {
    let (rate, stereo) = decode_stereo_frames(bytes)?;
    let data_bytes = u32::try_from(stereo.len().saturating_mul(2)).map_err(|_| "Audio too large for WAV".to_string())?;
    let riff_size = data_bytes.checked_add(36).ok_or_else(|| "Audio too large for WAV".to_string())?;
    let mut wav = Vec::with_capacity(44 + data_bytes as usize);
    wav.extend_from_slice(b"RIFF");
    wav.extend_from_slice(&riff_size.to_le_bytes());
    wav.extend_from_slice(b"WAVEfmt ");
    wav.extend_from_slice(&16u32.to_le_bytes());
    wav.extend_from_slice(&1u16.to_le_bytes());
    wav.extend_from_slice(&2u16.to_le_bytes());
    wav.extend_from_slice(&rate.to_le_bytes());
    wav.extend_from_slice(&(rate * 4).to_le_bytes());
    wav.extend_from_slice(&4u16.to_le_bytes());
    wav.extend_from_slice(&16u16.to_le_bytes());
    wav.extend_from_slice(b"data");
    wav.extend_from_slice(&data_bytes.to_le_bytes());
    for s in stereo {
        let clamped = s.clamp(-1.0, 1.0);
        let pcm = if clamped < 0.0 { (clamped * 32768.0) as i16 } else { (clamped * 32767.0) as i16 };
        wav.extend_from_slice(&pcm.to_le_bytes());
    }
    Ok(wav)
}

#[tauri::command]
pub async fn audio_decode_wav(request: Request<'_>) -> Result<Response, String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected raw audio bytes".into());
    };
    let bytes = bytes.clone();
    let wav = tauri::async_runtime::spawn_blocking(move || decode_stereo_wav(bytes))
        .await
        .map_err(|e| e.to_string())??;
    Ok(Response::new(wav))
}

#[tauri::command]
pub async fn audio_decode_mono16k(request: Request<'_>) -> Result<Response, String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected raw audio bytes".into());
    };
    let bytes = bytes.clone();
    let pcm = tauri::async_runtime::spawn_blocking(move || decode_mono16k(bytes))
        .await
        .map_err(|e| e.to_string())??;
    let mut out = Vec::with_capacity(pcm.len() * 4);
    for s in pcm {
        out.extend_from_slice(&s.to_le_bytes());
    }
    Ok(Response::new(out))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    #[test]
    fn stream_buffer_handles_out_of_order_chunks_and_blocking_read() {
        let buf = StreamBuffer::new(Some(10));
        let reader_buf = buf.clone();
        let h = std::thread::spawn(move || {
            let mut r = reader_buf;
            let mut out = Vec::new();
            r.read_to_end(&mut out).unwrap();
            out
        });
        buf.push_chunk(1, b"world".to_vec());
        std::thread::sleep(std::time::Duration::from_millis(10));
        buf.push_chunk(0, b"hello".to_vec());
        buf.finish();
        assert_eq!(h.join().unwrap(), b"helloworld");

        let mut seeker = buf;
        assert!(seeker.is_seekable());
        assert_eq!(seeker.seek(SeekFrom::End(-5)).unwrap(), 5);
        let mut tail = [0u8; 5];
        seeker.read_exact(&mut tail).unwrap();
        assert_eq!(&tail, b"world");
    }

    #[test]
    fn eq_filter_flat_passthrough_and_boost_at_1khz() {
        let sr = 48000.0;
        let mut eq = EqFilter::new(sr);
        let mut l: Vec<f32> = (0..4800).map(|i| (2.0 * std::f32::consts::PI * 1000.0 * i as f32 / sr as f32).sin() * 0.25).collect();
        let mut r = l.clone();
        let orig = l.clone();
        eq.process(&mut l, &mut r);
        assert_eq!(l, orig);

        let mut boost = [0.0; 10];
        boost[5] = 6.0; // 1000 Hz +6 dB
        eq.set_gains(boost);
        eq.process(&mut l, &mut r);
        let rms_in: f32 = (orig[2400..].iter().map(|x| x * x).sum::<f32>() / 2400.0).sqrt();
        let rms_out: f32 = (l[2400..].iter().map(|x| x * x).sum::<f32>() / 2400.0).sqrt();
        let gain_db = 20.0 * (rms_out / rms_in).log10();
        assert!((gain_db - 6.0).abs() < 0.6, "expected ~6 dB boost at 1 kHz, got {gain_db} dB");
    }

    #[test]
    fn audiotoolbox_opus_decoder_decodes_silence_frame() {
        let mut dec = OpusDecoder::new(2).expect("AudioConverter Opus init failed");
        // Valid 20ms stereo Opus silence packet ([0xF8, 0xFF, 0xFE]); AudioToolbox trims 120 priming frames on packet 1,
        // then outputs full 960 stereo frames (1920 f32 samples) on subsequent packets.
        let s1 = dec.decode_packet(&[0xF8, 0xFF, 0xFE]).expect("Opus decode 1 failed");
        assert!(s1.len() > 0 && s1.len() <= 960 * 2);
        let s2 = dec.decode_packet(&[0xF8, 0xFF, 0xFE]).expect("Opus decode 2 failed");
        assert_eq!(s2.len(), 960 * 2);
    }

    #[test]
    fn symphonia_decodes_wav_from_stream_buffer() {
        let mut wav = Vec::new();
        let n_samples = 480u32;
        let data_bytes = n_samples * 4;
        wav.extend_from_slice(b"RIFF");
        wav.extend_from_slice(&(36 + data_bytes).to_le_bytes());
        wav.extend_from_slice(b"WAVEfmt ");
        wav.extend_from_slice(&16u32.to_le_bytes());
        wav.extend_from_slice(&1u16.to_le_bytes()); // PCM
        wav.extend_from_slice(&2u16.to_le_bytes()); // stereo
        wav.extend_from_slice(&48000u32.to_le_bytes());
        wav.extend_from_slice(&(48000u32 * 4).to_le_bytes());
        wav.extend_from_slice(&4u16.to_le_bytes());
        wav.extend_from_slice(&16u16.to_le_bytes());
        wav.extend_from_slice(b"data");
        wav.extend_from_slice(&data_bytes.to_le_bytes());
        for i in 0..n_samples {
            let s = ((i as f32 * 0.1).sin() * 10000.0) as i16;
            wav.extend_from_slice(&s.to_le_bytes());
            wav.extend_from_slice(&(-s).to_le_bytes());
        }

        let sb = StreamBuffer::new(Some(wav.len() as u64));
        sb.push_chunk(0, wav);
        sb.finish();
        let mss = MediaSourceStream::new(Box::new(sb), Default::default());
        let hint = hint_from_mime_or_path("audio/wav", None);
        let mut probed = symphonia::default::get_probe().format(&hint, mss, &Default::default(), &Default::default()).unwrap();
        let track = probed.format.default_track().unwrap().clone();
        let mut dec = symphonia::default::get_codecs().make(&track.codec_params, &Default::default()).unwrap();
        let pkt = probed.format.next_packet().unwrap();
        let decoded = dec.decode(&pkt).unwrap();
        let mut stereo = Vec::new();
        to_interleaved_stereo(&decoded, &mut stereo);
        assert_eq!(stereo.len(), n_samples as usize * 2);
        let _ = Cursor::new(stereo);
    }

    #[test]
    fn instantiate_auhal_and_time_pitch_units() {
        let auhal = instantiate_unit(kAudioUnitType_Output, kAudioUnitSubType_HALOutput).expect("AUHAL failed");
        let tp = instantiate_unit(kAudioUnitType_FormatConverter, kAudioUnitSubType_NewTimePitch).expect("NewTimePitch failed");
        unsafe {
            AudioComponentInstanceDispose(tp);
            AudioComponentInstanceDispose(auhal);
        }
    }

    #[test]
    fn audio_set_eq_and_bass_boost_preset() {
        let sr = 48000.0;
        let bass_boost = vec![6.0, 8.0, 5.0, 2.0, 0.0, -1.0, -1.0, 0.0, 0.0, 0.0];
        let v_before = engine().eq_version.load(Ordering::Acquire);
        audio_set_eq(bass_boost.clone()).unwrap();
        let v_after = engine().eq_version.load(Ordering::Acquire);
        assert!(v_after > v_before);
        let stored = *engine().eq_gains.lock().unwrap();
        assert_eq!(stored, [6.0, 8.0, 5.0, 2.0, 0.0, -1.0, -1.0, 0.0, 0.0, 0.0]);

        let mut eq = EqFilter::new(sr);
        eq.set_gains(stored);

        let n = 48000usize;
        let sub: Vec<f32> = (0..n).map(|i| (2.0 * std::f32::consts::PI * 25.0 * i as f32 / sr as f32).sin() * 0.05).collect();
        let mut sub_l = sub.clone();
        let mut sub_r = sub.clone();
        eq.process(&mut sub_l, &mut sub_r);
        let rms_sub_in = (sub[24000..].iter().map(|x| x * x).sum::<f32>() / 24000.0).sqrt();
        let rms_sub_out = (sub_l[24000..].iter().map(|x| x * x).sum::<f32>() / 24000.0).sqrt();
        let sub_db = 20.0 * (rms_sub_out / rms_sub_in).log10();
        assert!(sub_db > 3.5, "expected 25 Hz low-shelf boost > +3.5 dB, got {sub_db} dB");

        eq.set_gains(stored);
        let low: Vec<f32> = (0..n).map(|i| (2.0 * std::f32::consts::PI * 64.0 * i as f32 / sr as f32).sin() * 0.05).collect();
        let mut low_l = low.clone();
        let mut low_r = low.clone();
        eq.process(&mut low_l, &mut low_r);
        let rms_low_in = (low[24000..].iter().map(|x| x * x).sum::<f32>() / 24000.0).sqrt();
        let rms_low_out = (low_l[24000..].iter().map(|x| x * x).sum::<f32>() / 24000.0).sqrt();
        let low_db = 20.0 * (rms_low_out / rms_low_in).log10();
        assert!(low_db > 8.0, "expected 64 Hz boost > +8 dB, got {low_db} dB");

        eq.set_gains(stored);
        let mid: Vec<f32> = (0..n).map(|i| (2.0 * std::f32::consts::PI * 1000.0 * i as f32 / sr as f32).sin() * 0.1).collect();
        let mut mid_l = mid.clone();
        let mut mid_r = mid.clone();
        eq.process(&mut mid_l, &mut mid_r);
        let rms_mid_in = (mid[24000..].iter().map(|x| x * x).sum::<f32>() / 24000.0).sqrt();
        let rms_mid_out = (mid_l[24000..].iter().map(|x| x * x).sum::<f32>() / 24000.0).sqrt();
        let mid_db = 20.0 * (rms_mid_out / rms_mid_in).log10();
        assert!(mid_db < -0.5 && mid_db > -2.5, "expected slight 1 kHz dip, got {mid_db} dB");

        assert_eq!(soft_limit(0.5), 0.5);
        assert_eq!(soft_limit(-0.85), -0.85);
        assert!(soft_limit(2.5) > 0.85 && soft_limit(2.5) < 1.0);
        assert!(soft_limit(-2.5) < -0.85 && soft_limit(-2.5) > -1.0);

        audio_set_eq(vec![]).unwrap();
        let off = *engine().eq_gains.lock().unwrap();
        assert_eq!(off, [0.0; 10]);
        eq.set_gains(off);
        let mut flat_l = low.clone();
        let mut flat_r = low.clone();
        eq.process(&mut flat_l, &mut flat_r);
        assert_eq!(flat_l, low);
    }

    #[test]
    fn audio_seek_to_end_marks_ended_without_looping() {
        let e = engine();
        let d = &e.decks[0];
        d.dur_bits.store(120.0_f64.to_bits(), Ordering::Relaxed);
        d.playing.store(true, Ordering::Relaxed);
        d.ended.store(false, Ordering::Relaxed);
        d.seek_req.store(10.0_f64.to_bits(), Ordering::Relaxed);

        audio_seek(0, 120.0).unwrap();

        assert!(d.ended.load(Ordering::Acquire));
        assert!(!d.playing.load(Ordering::Relaxed));
        assert_eq!(d.seek_req.load(Ordering::Acquire), u64::MAX);
        assert_eq!(f64::from_bits(d.time_bits.load(Ordering::Relaxed)), 120.0);
    }

    #[test]
    fn should_stop_idle_auhal_respects_playing_and_grace_window() {
        assert!(!should_stop_idle_auhal(true, true, 10_000, 0));
        assert!(!should_stop_idle_auhal(false, false, 10_000, 0));
        assert!(!should_stop_idle_auhal(false, true, 5_000, 4_000));
        assert!(!should_stop_idle_auhal(false, true, 5_000, 5_500));
        assert!(should_stop_idle_auhal(false, true, 5_000, 3_000));
    }

    #[test]
    fn prepare_slot_updates_client_seq_and_resets_counters() {
        let e = engine();
        let d = &e.decks[1];
        d.time_bits.store(42.5_f64.to_bits(), Ordering::Relaxed);
        d.dur_bits.store(180.0_f64.to_bits(), Ordering::Relaxed);
        d.playing.store(true, Ordering::Relaxed);
        let prev_epoch = d.epoch.load(Ordering::Acquire);

        let next_epoch = prepare_slot(e, 1, 77).unwrap();

        assert_eq!(next_epoch, prev_epoch + 1);
        assert_eq!(d.client_seq.load(Ordering::Acquire), 77);
        assert!(!d.playing.load(Ordering::Relaxed));
        assert!(d.active.load(Ordering::Relaxed));
        assert_eq!(f64::from_bits(d.time_bits.load(Ordering::Relaxed)), 0.0);
        assert_eq!(f64::from_bits(d.dur_bits.load(Ordering::Relaxed)), 0.0);
    }

    #[test]
    fn opus_decoder_uses_channel_layout_when_channels_missing() {
        let mut params = CodecParameters::new();
        params.for_codec(CODEC_TYPE_OPUS);
        params.with_channel_layout(symphonia::core::audio::Layout::Mono);
        let dec = PacketDecoder::from_params(&params).expect("Opus from channel_layout failed");
        match dec {
            PacketDecoder::Opus(op) => assert_eq!(op.channels, 1),
            PacketDecoder::Symphonia(_) => panic!("expected Opus decoder"),
        }
    }

    #[test]
    fn decode_mono16k_decodes_and_resamples_wav() {
        // 0.25 s 48 kHz 16-bit stereo sine wave -> ~4000 mono samples at 16 kHz
        let sr = 48_000u32;
        let frames = (sr / 4) as usize;
        let data_bytes = (frames * 4) as u32;
        let mut wav = Vec::with_capacity(44 + data_bytes as usize);
        wav.extend_from_slice(b"RIFF");
        wav.extend_from_slice(&(36 + data_bytes).to_le_bytes());
        wav.extend_from_slice(b"WAVEfmt ");
        wav.extend_from_slice(&16u32.to_le_bytes());
        wav.extend_from_slice(&1u16.to_le_bytes()); // PCM
        wav.extend_from_slice(&2u16.to_le_bytes()); // stereo
        wav.extend_from_slice(&sr.to_le_bytes());
        wav.extend_from_slice(&(sr * 4).to_le_bytes());
        wav.extend_from_slice(&4u16.to_le_bytes());
        wav.extend_from_slice(&16u16.to_le_bytes());
        wav.extend_from_slice(b"data");
        wav.extend_from_slice(&data_bytes.to_le_bytes());
        for i in 0..frames {
            let s = ((std::f32::consts::TAU * 440.0 * i as f32 / sr as f32).sin() * 16000.0) as i16;
            wav.extend_from_slice(&s.to_le_bytes());
            wav.extend_from_slice(&s.to_le_bytes());
        }
        let pcm = decode_mono16k(wav.clone()).expect("decode_mono16k failed on WAV");
        assert!((3950..=4050).contains(&pcm.len()), "got len {}", pcm.len());
        assert!(pcm.iter().any(|&v| v.abs() > 0.1));

        let stereo_wav = decode_stereo_wav(wav).expect("decode_stereo_wav failed on WAV");
        assert_eq!(&stereo_wav[0..4], b"RIFF");
        assert_eq!(&stereo_wav[8..12], b"WAVE");
        assert_eq!(stereo_wav.len(), 44 + frames * 4);
    }

    #[test]
    fn fast_forward_advances_unseekable_stream_to_target_start() {
        let sr = 48_000u32;
        let frames = (sr * 3) as usize;
        let data_bytes = (frames * 4) as u32;
        let mut wav = Vec::with_capacity(44 + data_bytes as usize);
        wav.extend_from_slice(b"RIFF");
        wav.extend_from_slice(&(36 + data_bytes).to_le_bytes());
        wav.extend_from_slice(b"WAVEfmt ");
        wav.extend_from_slice(&16u32.to_le_bytes());
        wav.extend_from_slice(&1u16.to_le_bytes());
        wav.extend_from_slice(&2u16.to_le_bytes());
        wav.extend_from_slice(&sr.to_le_bytes());
        wav.extend_from_slice(&(sr * 4).to_le_bytes());
        wav.extend_from_slice(&4u16.to_le_bytes());
        wav.extend_from_slice(&16u16.to_le_bytes());
        wav.extend_from_slice(b"data");
        wav.extend_from_slice(&data_bytes.to_le_bytes());
        for i in 0..frames {
            let s = ((std::f32::consts::TAU * 440.0 * i as f32 / sr as f32).sin() * 12000.0) as i16;
            wav.extend_from_slice(&s.to_le_bytes());
            wav.extend_from_slice(&s.to_le_bytes());
        }

        // Open as an unknown-length stream before finish(), so it is unseekable (just like live YouTube chunks).
        let buf = StreamBuffer::new(None);
        buf.push_chunk(0, wav);
        assert!(!buf.is_seekable());
        assert!(!buf.is_eof());

        let mss = MediaSourceStream::new(Box::new(buf.clone()), Default::default());
        let mut hint = Hint::new();
        hint.with_extension("wav");
        let probed = symphonia::default::get_probe()
            .format(&hint, mss, &FormatOptions { enable_gapless: true, ..Default::default() }, &MetadataOptions::default())
            .expect("probe wav stream");
        let mut format = probed.format;
        let track = format.tracks().first().expect("wav track").clone();
        let track_id = track.id;
        let time_base = track.codec_params.time_base;
        let mut decoder = PacketDecoder::from_params(&track.codec_params).expect("wav decoder");

        let (pkt, secs) = fast_forward_to(&mut *format, &mut decoder, track_id, time_base, 1.5, || false)
            .expect("fast_forward_to ok")
            .expect("reached target packet");
        assert_eq!(pkt.track_id(), track_id);
        assert!((1.49..=1.65).contains(&secs), "expected packet near 1.5s, got {secs}");
    }
}
