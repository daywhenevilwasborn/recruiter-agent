// The public address. Every request goes to the agent Worker through a service binding;
// any host other than the production one (e.g. per-deployment preview URLs) gets 404.
interface Env { AGENT: Fetcher; PROD_HOST: string }

export const onRequest: PagesFunction<Env> = async ({ request, env }) => {
  if (new URL(request.url).host !== env.PROD_HOST) return new Response("Not found", { status: 404 });
  return env.AGENT.fetch(request);
};
