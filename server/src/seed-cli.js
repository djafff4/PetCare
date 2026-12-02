import 'dotenv/config';
import { initSchema, seedIfEmpty } from './db.js';

initSchema();
seedIfEmpty(true);
console.log('[PetCare Connect] Database berhasil di-reset dan diisi ulang dengan data pilot Kota Tegal.');
