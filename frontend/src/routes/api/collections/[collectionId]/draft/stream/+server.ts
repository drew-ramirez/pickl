import type { RequestHandler } from '@sveltejs/kit';
import { subscribeDraft } from '$lib/server/draft-sync';

export const GET: RequestHandler = ({ params }) => {
  const collectionId = params.collectionId;
  let closed = false;

  const stream = new ReadableStream({
    start(controller) {
      // helper that won't throw after close
      const safeEnqueue = (payload: string) => {
        if (closed) return;
        try {
          controller.enqueue(payload);
        } catch {
          // controller is closed, mark and ignore
          closed = true;
        }
      };

      // initial ping
      safeEnqueue(`data: ${JSON.stringify({ type: 'ping' })}\n\n`);

      const send = (payload: string) => {
        safeEnqueue(`data: ${payload}\n\n`);
      };

      const unsubscribe = subscribeDraft(collectionId, send);

      const interval = setInterval(() => {
        safeEnqueue(`data: ${JSON.stringify({ type: 'ping' })}\n\n`);
      }, 25_000);

      // stash cleanup
      (controller as any)._cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(interval);
        unsubscribe();
      };
    },
    cancel() {
      // called when client disconnects
      const c = this as any;
      if (typeof c._cleanup === 'function') {
        c._cleanup();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache',
      connection: 'keep-alive',
    },
  });
};
