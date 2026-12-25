import { emptyPost } from '../../../empty-post';

export const POST = emptyPost((id) => `/api/cameras/accesses/${id}/keep-alive`);
