// Rularea pipeline-ului — apelat de GitHub Actions (.github/workflows/pipeline.yml).
// Local: npm run pipeline:run (cu CLAUDE_CODE_OAUTH_TOKEN etc. în .env.local).
import { config } from "dotenv";
import path from "node:path";

config({ path: path.join(import.meta.dirname, "..", "..", ".env.local"), quiet: true });

import { editorLinksWaiting, runPipeline } from "../../src/lib/pipeline/run";
import { runUtil } from "../../src/lib/pipeline/util";
import { requestRevalidate } from "../../src/lib/revalidate";

const since = new Date().toISOString();
(async () => {
  // linkurile editorului întâi, imediat, apoi rularea obișnuită (colectare, știri automate)
  if (await editorLinksWaiting()) {
    console.log("Linkurile editorului, înaintea celorlalte:");
    console.log(JSON.stringify(await runPipeline({ editorOnly: true }), null, 2));
    console.log((await requestRevalidate({ since })) ? "site reîmprospătat (linkurile editorului)" : "reîmprospătarea a eșuat");
  }
  const summary = await runPipeline();
  console.log(JSON.stringify(summary, null, 2));
  // rubrica Util (util.ts): planul săptămânii și articolul orei; o eroare nu atinge știrile.
  // Cu un link nou al editorului la coadă, Util așteaptă rularea următoare.
  if (await editorLinksWaiting()) console.log("Util amânat: link nou de la editor la coadă");
  else for (const line of await runUtil().catch((e) => [`Util: ${e}`])) console.log(line);
  // paginile nu se mai refac după ceas: site-ul arată acum știrile noi
  console.log((await requestRevalidate({ since })) ? "site reîmprospătat" : "reîmprospătarea site-ului a eșuat (se reface în max. o oră)");
  process.exit(0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
