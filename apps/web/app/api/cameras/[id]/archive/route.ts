import { emptyPost } from '../../empty-post';

export const POST = emptyPost((id) => `/api/cameras/${id}/archive`);
