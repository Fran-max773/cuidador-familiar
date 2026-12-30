-- Grupos familiares
CREATE TABLE grupos (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo     text UNIQUE NOT NULL,
  creado_en  timestamptz DEFAULT now()
);

-- Miembros del grupo
CREATE TABLE miembros (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grupo_id     uuid REFERENCES grupos(id) ON DELETE CASCADE,
  nombre       text NOT NULL,
  es_principal boolean DEFAULT false,
  unido_en     timestamptz DEFAULT now()
);

-- Perfil del familiar (uno por grupo, guardado como JSON)
CREATE TABLE perfil (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grupo_id  uuid REFERENCES grupos(id) ON DELETE CASCADE UNIQUE,
  datos     jsonb NOT NULL DEFAULT '{}'
);

-- Medicaciones
CREATE TABLE medicaciones (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grupo_id        uuid REFERENCES grupos(id) ON DELETE CASCADE,
  nombre          text NOT NULL,
  horas           text[] NOT NULL DEFAULT '{}',
  dosis           text DEFAULT '',
  fecha_inicio    date NOT NULL,
  fecha_fin       date NOT NULL,
  completadas_en  text[] NOT NULL DEFAULT '{}',
  creado_en       timestamptz DEFAULT now()
);

-- Tareas
CREATE TABLE tareas (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grupo_id        uuid REFERENCES grupos(id) ON DELETE CASCADE,
  texto           text NOT NULL,
  completada      boolean DEFAULT false,
  fecha           date NOT NULL,
  prioridad       text DEFAULT 'normal',
  completada_por  text DEFAULT '',
  asignada_a      text DEFAULT '',
  creado_en       timestamptz DEFAULT now()
);

-- Citas
CREATE TABLE citas (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grupo_id  uuid REFERENCES grupos(id) ON DELETE CASCADE,
  tipo      text NOT NULL,
  titulo    text NOT NULL,
  fecha     date NOT NULL,
  hora      text NOT NULL,
  lugar     text DEFAULT '',
  notas     text DEFAULT '',
  realizada boolean DEFAULT false,
  creado_en timestamptz DEFAULT now()
);

-- Migración: añadir columna realizada si la tabla ya existe
ALTER TABLE citas ADD COLUMN IF NOT EXISTS realizada boolean DEFAULT false;

-- Migración: quién solicitó la tarea
ALTER TABLE tareas ADD COLUMN IF NOT EXISTS creada_por text DEFAULT '';

-- Migración 2026-10: tareas de días pasados que ya no hace falta hacer (ya aplicada)
ALTER TABLE tareas ADD COLUMN IF NOT EXISTS descartada boolean DEFAULT false;

-- Permitir acceso público (la seguridad la da el código del grupo)
ALTER TABLE grupos     ENABLE ROW LEVEL SECURITY;
ALTER TABLE miembros   ENABLE ROW LEVEL SECURITY;
ALTER TABLE perfil     ENABLE ROW LEVEL SECURITY;
ALTER TABLE medicaciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE tareas     ENABLE ROW LEVEL SECURITY;
ALTER TABLE citas      ENABLE ROW LEVEL SECURITY;

CREATE POLICY "acceso_publico" ON grupos      FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "acceso_publico" ON miembros    FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "acceso_publico" ON perfil      FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "acceso_publico" ON medicaciones FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "acceso_publico" ON tareas      FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "acceso_publico" ON citas       FOR ALL USING (true) WITH CHECK (true);

-- Activar realtime
ALTER PUBLICATION supabase_realtime ADD TABLE medicaciones, tareas, citas, perfil;

-- ─────────────────────────────────────────────────────────────────────────────
-- Migración 2026-10: Mediciones (tensión, azúcar, temperatura, peso, saturación, pulso)
-- Ejecutar este bloque en el SQL Editor de Supabase.
-- Los GRANT son necesarios para tablas nuevas a partir del 30-oct-2026.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mediciones (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grupo_id       uuid REFERENCES grupos(id) ON DELETE CASCADE,
  tipo           text NOT NULL,
  valor          numeric NOT NULL,
  valor2         numeric,
  persona        text NOT NULL DEFAULT '',
  fecha          date NOT NULL,
  hora           text NOT NULL,
  notas          text DEFAULT '',
  registrada_por text DEFAULT '',
  creado_en      timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS mediciones_grupo_fecha ON mediciones (grupo_id, fecha DESC);

ALTER TABLE mediciones ENABLE ROW LEVEL SECURITY;
CREATE POLICY "acceso_publico" ON mediciones FOR ALL USING (true) WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mediciones TO anon, authenticated;

ALTER PUBLICATION supabase_realtime ADD TABLE mediciones;


-- Migración 2026-12-05: quién marcó cada toma y cuándo ({"2026-12-05_09:00": {"por": "Rosa", "en": "2026-12-05T08:12:00Z"}})
ALTER TABLE medicaciones ADD COLUMN IF NOT EXISTS tomas_info jsonb NOT NULL DEFAULT '{}';


-- ─────────────────────────────────────────────────────────────────────────────
-- Migración 2026-12-28 (tanda 3): tareas que se repiten y diario de incidencias
-- ─────────────────────────────────────────────────────────────────────────────
-- Regla de repetición: se guarda una vez; cada día que toca se crea una tarea normal con serie_id.
-- ultima_generada = última fecha para la que ya se creó (así una tarea borrada o movida no reaparece).
CREATE TABLE IF NOT EXISTS tareas_repetidas (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grupo_id        uuid REFERENCES grupos(id) ON DELETE CASCADE,
  texto           text NOT NULL,
  asignada_a      text DEFAULT '',
  creada_por      text DEFAULT '',
  frecuencia      text NOT NULL,              -- 'dia' | 'semana' | 'mes'
  dias_semana     int[] NOT NULL DEFAULT '{}', -- 0 = domingo … 6 = sábado (solo 'semana')
  dia_mes         int,                         -- 1-31 (solo 'mes'; si el mes es más corto, el último día)
  desde           date NOT NULL,
  activa          boolean NOT NULL DEFAULT true,
  ultima_generada date,
  creado_en       timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tareas_repetidas_grupo ON tareas_repetidas (grupo_id);

ALTER TABLE tareas ADD COLUMN IF NOT EXISTS serie_id uuid;
-- Dos móviles del grupo no pueden crear la misma tarea repetida dos veces el mismo día
CREATE UNIQUE INDEX IF NOT EXISTS tareas_serie_fecha ON tareas (serie_id, fecha) WHERE serie_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS incidencias (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grupo_id      uuid REFERENCES grupos(id) ON DELETE CASCADE,
  fecha         date NOT NULL,
  hora          text NOT NULL DEFAULT '',
  tipo          text NOT NULL,                -- caida | noche | comida | confusion | fiebre | orina | otra
  texto         text DEFAULT '',
  apuntada_por  text DEFAULT '',
  creado_en     timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS incidencias_grupo_fecha ON incidencias (grupo_id, fecha DESC);

ALTER TABLE tareas_repetidas ENABLE ROW LEVEL SECURITY;
ALTER TABLE incidencias ENABLE ROW LEVEL SECURITY;
-- Se puede ejecutar dos veces sin error
DROP POLICY IF EXISTS "acceso_publico" ON tareas_repetidas;
DROP POLICY IF EXISTS "acceso_publico" ON incidencias;
CREATE POLICY "acceso_publico" ON tareas_repetidas FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "acceso_publico" ON incidencias FOR ALL USING (true) WITH CHECK (true);
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE tareas_repetidas, incidencias TO anon, authenticated;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE tareas_repetidas;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE incidencias;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
-- IMPORTANTE: ejecutar ANTES de publicar el código (crear grupo ya manda serie_id en las tareas)

-- ── Migración 2026-12-30: camino B, medicación y citas por persona ──────────────
-- «para» = de quién es: '' = la persona cuidada (todo lo que ya había queda así),
-- nombre del miembro del grupo = sus pastillas o citas propias.
-- Se puede ejecutar dos veces sin error. Ejecutar ANTES de publicar el código.
ALTER TABLE medicaciones ADD COLUMN IF NOT EXISTS para text NOT NULL DEFAULT '';
ALTER TABLE citas ADD COLUMN IF NOT EXISTS para text NOT NULL DEFAULT '';
