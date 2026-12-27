// Public metadata for known links only. Never load returned player HTML.
const links = process.argv.slice(2);
for (const link of links) {
  const url = new URL(link);
  if (!["www.youtube.com","soundcloud.com"].includes(url.hostname) || url.protocol!=="https:") throw Error("Invalid control");
  const endpoint = new URL("/oembed",url.origin);
  endpoint.search = new URLSearchParams({url:link,format:"json"});
  const start = performance.now();
  try {
    const response = await fetch(endpoint,{redirect:"error",signal:AbortSignal.timeout(10000)});
    const {title,author_name} = response.ok ? await response.json() : {};
    console.log(JSON.stringify({link,status:response.status,title,author_name,ms:Math.round(performance.now()-start)}));
  } catch(e) {
    console.log(JSON.stringify({link,error:e.cause?.code??e.name,ms:Math.round(performance.now()-start)}));
    process.exitCode=1;
  }
}
