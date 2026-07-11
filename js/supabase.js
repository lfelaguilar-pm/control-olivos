"use strict";

const SUPABASE_URL = "https://uilhhgiulqjjgvzdepet.supabase.co";
const SUPABASE_KEY = "sb_publishable_2OGH0bOyP1LAVjRlBrs2Qw_c8Yw8k40";

if (!window.supabase) {
  throw new Error("No se pudo cargar la librería de Supabase.");
}

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});
