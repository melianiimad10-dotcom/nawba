import { z } from 'zod';
import { paginationSchema } from './common';

export const notificationQuerySchema = paginationSchema.extend({
  unreadOnly: z.coerce.boolean().optional(),
});

export type NotificationQuery = z.infer<
  typeof notificationQuerySchema
>;
