import { sentHtml } from "../../../lib/site/contact";
import { HTML } from "../../../lib/site/shell";
export const dynamic = "force-static";
export const GET = () => new Response(sentHtml(), { headers: HTML });
