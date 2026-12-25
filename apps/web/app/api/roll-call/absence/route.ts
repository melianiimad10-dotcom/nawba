import { absenceNoteSchema } from '@nawba/shared';
import { putJson } from '../put';

export const PUT = putJson('/api/roll-call/absence', absenceNoteSchema);
