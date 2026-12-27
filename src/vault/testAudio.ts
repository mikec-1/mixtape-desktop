// Original synthesized WAV audio fixtures for isolated playback, queue, seek, failure, retry and replacement tests.
// Kept strictly separate from artist catalogue songs.

function encodeWavDataUri(freqs: number[], durationSec = 6, sampleRate = 8000): string {
  const numSamples = Math.floor(sampleRate * durationSec);
  const buffer = new ArrayBuffer(44 + numSamples);
  const view = new DataView(buffer);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + numSamples, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM header size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true); // byte rate (8-bit mono)
  view.setUint16(32, 1, true); // block align
  view.setUint16(34, 8, true); // 8-bit unsigned PCM
  writeStr(36, "data");
  view.setUint32(40, numSamples, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const env = Math.min(1, t / 0.08) * Math.min(1, (durationSec - t) / 0.12);
    let sample = 0;
    for (const f of freqs) sample += Math.sin(2 * Math.PI * f * t);
    sample = (sample / freqs.length) * 0.28 * env;
    view.setUint8(44 + i, Math.max(0, Math.min(255, Math.round(128 + sample * 127))));
  }

  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

export type TestAudioFixture = {
  id: string;
  recording: string;
  title: string;
  subtitle: string;
  duration: string;
  sources: {
    source: string;
    label: string;
    file?: string;
    broken?: boolean;
  }[];
};

let cachedFixtures: TestAudioFixture[] | undefined;

export function getTestAudioFixtures(): TestAudioFixture[] {
  if (cachedFixtures) return cachedFixtures;
  cachedFixtures = [
    {
      id: "vault-test:alpha",
      recording: "vault-test:alpha",
      title: "Fixture Alpha (A-Minor Chord)",
      subtitle: "Isolated test fixture · 2 valid takes + 1 broken source",
      duration: "0:06",
      sources: [
        { source: "vault-test:alpha:v1", label: "Take A (220/261/330 Hz)", file: encodeWavDataUri([220, 261.63, 329.63], 6) },
        { source: "vault-test:alpha:v2", label: "Take B (293/349/440 Hz)", file: encodeWavDataUri([293.66, 349.23, 440], 6) },
        { source: "vault-test:alpha:broken", label: "Broken source (simulates stream failure)", broken: true },
      ],
    },
    {
      id: "vault-test:beta",
      recording: "vault-test:beta",
      title: "Fixture Beta (C-Major Chord)",
      subtitle: "Isolated test fixture · Next-track & queue handoff",
      duration: "0:06",
      sources: [
        { source: "vault-test:beta:v1", label: "Take A (261/329/392 Hz)", file: encodeWavDataUri([261.63, 329.63, 392], 6) },
        { source: "vault-test:beta:v2", label: "Take B (349/440/523 Hz)", file: encodeWavDataUri([349.23, 440, 523.25], 6) },
      ],
    },
  ];
  return cachedFixtures;
}
