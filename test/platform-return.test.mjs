import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";

test("standalone console uses a fixed, non-authenticated platform return link", () => {
  const app = readFileSync(new URL("../web/app.js", import.meta.url), "utf8");
  const style = readFileSync(new URL("../web/styles.css", import.meta.url), "utf8");
  assert.match(app, /class="platform-return" href="https:\/\/salesos\.se\/" target="_blank" rel="noopener noreferrer"/);
  assert.match(app, /nav\.platform/);
  assert.match(style, /\.platform-return/);
  assert.doesNotMatch(app, /salesos\.authToken|return_to=.*token/);
});
