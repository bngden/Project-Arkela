'use strict';

const { z } = require('zod');

exports.challenge = {
  query: z.object({ 'hub.mode': z.literal('subscribe'), 'hub.verify_token': z.string(), 'hub.challenge': z.string().min(1) }),
};
exports.receive = {
  body: z.object({
    entry: z.array(
      z.object({
        changes: z.array(
          z.object({ value: z.object({ statuses: z.array(z.object({ id: z.string(), status: z.string() })).optional() }).passthrough() }),
        ),
      }),
    ),
  }),
};
