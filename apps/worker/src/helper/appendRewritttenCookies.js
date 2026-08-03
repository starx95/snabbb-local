export function appendRewrittenCookies(outHeaders, upstreamRes, targetDomain = ".snabbb.com") {
  const setCookies = upstreamRes.headers.getSetCookie?.() ?? [];
  for (const cookie of setCookies) {
    let rewritten = cookie;

    if (/Domain=/i.test(rewritten)) {
      rewritten = rewritten.replace(/Domain=[^;]+/i, `Domain=${targetDomain}`);
    } else {
      rewritten = `${rewritten}; Domain=${targetDomain}`;
    }

    outHeaders.append("Set-Cookie", rewritten);
  }
}