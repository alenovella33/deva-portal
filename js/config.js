/*
  Configuración del Portal de Referentes DEVA.

  - Si dejás estos dos valores vacíos, el portal arranca en MODO DEMO
    (los datos quedan solo en tu navegador, sirve para probar).
  - Para usarlo de verdad, pegá acá los datos de tu proyecto de Supabase
    (Project Settings → API). Ver LEEME.md.

  La "anon key" es pública por diseño: la seguridad la dan las reglas
  (Row Level Security) del archivo supabase/schema.sql.
*/
window.DEVA_CONFIG = {
  SUPABASE_URL: 'https://zrjdjykfegosskjtuauy.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_7ECIn7XvXmMmPC5kPBNIVg_PvObPiCd'
};
