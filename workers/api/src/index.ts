import { handleWrappedRequest, type WrappedEnv } from "./wrapped/routes.js";

const BASE_PATH = "/pundora/api/v1";

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);

    if (pathname === `${BASE_PATH}/greeting`) {
      if (request.method !== "GET") return Response.json({ error: "method_not_allowed" }, { status: 405, headers: { Allow: "GET" } });
      return Response.json({ message: "The Worker says hi" });
    }

    const wrappedResponse = await handleWrappedRequest(request, env as Env & WrappedEnv);
    if (wrappedResponse) return wrappedResponse;

    return Response.json({ error: "not_found" }, { status: 404 });
  },
} satisfies ExportedHandler<Env>;
