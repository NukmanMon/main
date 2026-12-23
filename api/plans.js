import { neon } from "@neondatabase/serverless";
import { metric } from "@vercel/functions";

const VALID_CATEGORIES = new Set([
  "kafe",
  "kuliner",
  "olahraga",
  "wisata",
  "game",
  "hiburan",
]);

let _sql = null;
let _schemaReady = null;

function getSql() {
  if (!_sql) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error("DATABASE_URL belum terkonfigurasi.");
    }
    _sql = neon(url);
  }
  return _sql;
}

function isoDateOffset(days) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function buildSamplePlans() {
  const now = Date.now();
  return [
    {
      id: "sample-1",
      nama: "Raka, Dinda & Bima",
      tanggal: isoDateOffset(0),
      waktu: "16:30",
      destinasi: "Kopi Titik Temu, Jakarta Selatan",
      kategori: "kafe",
      catatan: "Bahas rencana liburan akhir bulan, kumpul di area teras lantai 2.",
      selesai: false,
      createdAt: now - 300000,
    },
    {
      id: "sample-2",
      nama: "Tim Badminton Sabtu",
      tanggal: isoDateOffset(3),
      waktu: "08:00",
      destinasi: "GOR Cempaka Putih — Lapangan 3",
      kategori: "olahraga",
      catatan: "Bawa raket masing-masing dan sepatu indoor. Patungan shuttlecock di lokasi.",
      selesai: false,
      createdAt: now - 200000,
    },
    {
      id: "sample-3",
      nama: "Nadia, Fajar & Sari",
      tanggal: isoDateOffset(6),
      waktu: "19:00",
      destinasi: "Gartenhaus Bistro & Lounge",
      kategori: "kuliner",
      catatan: "Dress code rapi santai (smart casual). Reservasi atas nama Nadia.",
      selesai: false,
      createdAt: now - 100000,
    },
    {
      id: "sample-4",
      nama: "Komunitas Strategi",
      tanggal: isoDateOffset(-2),
      waktu: "14:00",
      destinasi: "Meeple & Brew Board Game Cafe",
      kategori: "game",
      catatan: "Sesi turnamen Catan & Ticket to Ride.",
      selesai: true,
      createdAt: now - 500000,
    },
  ];
}

function mapRow(row) {
  return {
    id: row.id,
    nama: row.nama,
    tanggal: row.tanggal,
    waktu: row.waktu,
    destinasi: row.destinasi,
    kategori: row.kategori,
    catatan: row.catatan || "",
    selesai: Boolean(row.selesai),
    createdAt: Number(row.created_at),
  };
}

async function seedSampleRows(sql) {
  const samples = buildSamplePlans();
  for (const p of samples) {
    await sql`
      INSERT INTO plans (id, nama, tanggal, waktu, destinasi, kategori, catatan, selesai, created_at)
      VALUES (${p.id}, ${p.nama}, ${p.tanggal}, ${p.waktu}, ${p.destinasi}, ${p.kategori}, ${p.catatan}, ${p.selesai}, ${p.createdAt})
      ON CONFLICT (id) DO NOTHING
    `;
  }
}

async function ensureSchema() {
  if (!_schemaReady) {
    _schemaReady = (async () => {
      const sql = getSql();
      await sql`
        CREATE TABLE IF NOT EXISTS plans (
          id TEXT PRIMARY KEY,
          nama TEXT NOT NULL,
          tanggal TEXT NOT NULL,
          waktu TEXT NOT NULL,
          destinasi TEXT NOT NULL,
          kategori TEXT NOT NULL DEFAULT 'kafe',
          catatan TEXT NOT NULL DEFAULT '',
          selesai BOOLEAN NOT NULL DEFAULT FALSE,
          created_at BIGINT NOT NULL
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS app_meta (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        )
      `;
      const meta = await sql`SELECT value FROM app_meta WHERE key = 'seeded_v1'`;
      if (meta.length === 0) {
        const countRows = await sql`SELECT COUNT(*)::int AS cnt FROM plans`;
        if ((countRows[0]?.cnt ?? 0) === 0) {
          await seedSampleRows(sql);
        }
        await sql`
          INSERT INTO app_meta (key, value)
          VALUES ('seeded_v1', 'true')
          ON CONFLICT (key) DO NOTHING
        `;
      }
    })().catch((err) => {
      _schemaReady = null;
      throw err;
    });
  }
  return _schemaReady;
}

function cleanText(val, maxLen) {
  return String(val ?? "").trim().slice(0, maxLen);
}

function validateDate(val) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(val ?? "").trim());
}

function validateTime(val) {
  return /^\d{2}:\d{2}$/.test(String(val ?? "").trim());
}

function sanitizeCategory(val) {
  const c = String(val ?? "").trim().toLowerCase();
  return VALID_CATEGORIES.has(c) ? c : "kafe";
}

function recordMetric(action, outcome, startedAt) {
  try {
    metric("plans.db_operation", 1, { action, outcome });
    metric("plans.db_duration_ms", Math.round(performance.now() - startedAt), {
      action,
      outcome,
    });
  } catch {
    // No-op when metrics runtime is unavailable.
  }
}

export async function GET() {
  const startedAt = performance.now();
  try {
    await ensureSchema();
    const sql = getSql();
    const rows = await sql`
      SELECT id, nama, tanggal, waktu, destinasi, kategori, catatan, selesai, created_at
      FROM plans
      ORDER BY created_at DESC
    `;
    recordMetric("list", "success", startedAt);
    return Response.json(
      { plans: rows.map(mapRow), storage: "neon-postgres" },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("GET /api/plans error:", err);
    recordMetric("list", "error", startedAt);
    return Response.json(
      { error: "Gagal mengambil data rencana dari database." },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  const startedAt = performance.now();
  let action = "create";
  try {
    await ensureSchema();
    const sql = getSql();
    const body = await request.json().catch(() => ({}));

    if (body.action === "seed") {
      action = "seed";
      await seedSampleRows(sql);
      const rows = await sql`
        SELECT id, nama, tanggal, waktu, destinasi, kategori, catatan, selesai, created_at
        FROM plans
        ORDER BY created_at DESC
      `;
      recordMetric(action, "success", startedAt);
      return Response.json({ plans: rows.map(mapRow) }, { status: 200 });
    }

    if (body.action === "clearDone") {
      action = "clear_done";
      const deleted = await sql`
        DELETE FROM plans
        WHERE selesai = TRUE
        RETURNING id
      `;
      recordMetric(action, "success", startedAt);
      return Response.json({ deletedCount: deleted.length }, { status: 200 });
    }

    const nama = cleanText(body.nama, 120);
    const tanggal = cleanText(body.tanggal, 10);
    const waktu = cleanText(body.waktu, 5);
    const destinasi = cleanText(body.destinasi, 140);
    const kategori = sanitizeCategory(body.kategori);
    const catatan = cleanText(body.catatan, 280);

    if (!nama || !validateDate(tanggal) || !validateTime(waktu) || !destinasi) {
      recordMetric(action, "invalid", startedAt);
      return Response.json(
        { error: "Nama, tanggal (YYYY-MM-DD), waktu (HH:MM), dan destinasi wajib valid." },
        { status: 400 }
      );
    }

    const id = `plan-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const createdAt = Date.now();
    const rows = await sql`
      INSERT INTO plans (id, nama, tanggal, waktu, destinasi, kategori, catatan, selesai, created_at)
      VALUES (${id}, ${nama}, ${tanggal}, ${waktu}, ${destinasi}, ${kategori}, ${catatan}, FALSE, ${createdAt})
      RETURNING id, nama, tanggal, waktu, destinasi, kategori, catatan, selesai, created_at
    `;

    recordMetric(action, "success", startedAt);
    return Response.json({ plan: mapRow(rows[0]) }, { status: 201 });
  } catch (err) {
    console.error("POST /api/plans error:", err);
    recordMetric(action, "error", startedAt);
    return Response.json(
      { error: "Gagal menyimpan rencana ke database." },
      { status: 500 }
    );
  }
}

export async function PATCH(request) {
  const startedAt = performance.now();
  try {
    await ensureSchema();
    const sql = getSql();
    const url = new URL(request.url);
    const body = await request.json().catch(() => ({}));
    const id = cleanText(url.searchParams.get("id") || body.id, 100);

    if (!id) {
      recordMetric("update", "invalid", startedAt);
      return Response.json({ error: "ID rencana wajib diisi." }, { status: 400 });
    }

    const existing = await sql`
      SELECT id, nama, tanggal, waktu, destinasi, kategori, catatan, selesai, created_at
      FROM plans
      WHERE id = ${id}
    `;
    if (existing.length === 0) {
      recordMetric("update", "not_found", startedAt);
      return Response.json({ error: "Rencana tidak ditemukan." }, { status: 404 });
    }

    const cur = existing[0];
    const nama = body.nama !== undefined ? cleanText(body.nama, 120) : cur.nama;
    const tanggal = body.tanggal !== undefined ? cleanText(body.tanggal, 10) : cur.tanggal;
    const waktu = body.waktu !== undefined ? cleanText(body.waktu, 5) : cur.waktu;
    const destinasi = body.destinasi !== undefined ? cleanText(body.destinasi, 140) : cur.destinasi;
    const kategori = body.kategori !== undefined ? sanitizeCategory(body.kategori) : cur.kategori;
    const catatan = body.catatan !== undefined ? cleanText(body.catatan, 280) : cur.catatan;
    const selesai = body.selesai !== undefined ? Boolean(body.selesai) : Boolean(cur.selesai);

    if (!nama || !validateDate(tanggal) || !validateTime(waktu) || !destinasi) {
      recordMetric("update", "invalid", startedAt);
      return Response.json(
        { error: "Perubahan data tidak valid." },
        { status: 400 }
      );
    }

    const rows = await sql`
      UPDATE plans
      SET nama = ${nama},
          tanggal = ${tanggal},
          waktu = ${waktu},
          destinasi = ${destinasi},
          kategori = ${kategori},
          catatan = ${catatan},
          selesai = ${selesai}
      WHERE id = ${id}
      RETURNING id, nama, tanggal, waktu, destinasi, kategori, catatan, selesai, created_at
    `;

    recordMetric("update", "success", startedAt);
    return Response.json({ plan: mapRow(rows[0]) }, { status: 200 });
  } catch (err) {
    console.error("PATCH /api/plans error:", err);
    recordMetric("update", "error", startedAt);
    return Response.json(
      { error: "Gagal memperbarui rencana di database." },
      { status: 500 }
    );
  }
}

export async function DELETE(request) {
  const startedAt = performance.now();
  try {
    await ensureSchema();
    const sql = getSql();
    const url = new URL(request.url);
    const id = cleanText(url.searchParams.get("id"), 100);

    if (!id) {
      recordMetric("delete", "invalid", startedAt);
      return Response.json({ error: "ID rencana wajib diisi." }, { status: 400 });
    }

    const deleted = await sql`
      DELETE FROM plans
      WHERE id = ${id}
      RETURNING id
    `;

    if (deleted.length === 0) {
      recordMetric("delete", "not_found", startedAt);
      return Response.json({ error: "Rencana tidak ditemukan." }, { status: 404 });
    }

    recordMetric("delete", "success", startedAt);
    return Response.json({ deletedId: deleted[0].id }, { status: 200 });
  } catch (err) {
    console.error("DELETE /api/plans error:", err);
    recordMetric("delete", "error", startedAt);
    return Response.json(
      { error: "Gagal menghapus rencana dari database." },
      { status: 500 }
    );
  }
}
