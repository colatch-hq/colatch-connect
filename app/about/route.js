import { aboutHtml } from "../../lib/site/about";
import { HTML } from "../../lib/site/shell";
export const dynamic = "force-static";
export const revalidate = 86400;
export const GET = () => new Response(aboutHtml(), { headers: HTML });
