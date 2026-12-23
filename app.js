(() => {
  "use strict";

  const API_URL = "/api/plans";

  const CATEGORIES = [
    { id: "kafe", label: "Kafe & Ngobrol", color: "#2563eb", soft: "#eff6ff" },
    { id: "kuliner", label: "Kuliner", color: "#e11d48", soft: "#fff1f2" },
    { id: "olahraga", label: "Olahraga", color: "#059669", soft: "#ecfdf5" },
    { id: "wisata", label: "Wisata Alam", color: "#0d9488", soft: "#f0fdfa" },
    { id: "game", label: "Board Game", color: "#7c3aed", soft: "#f5f3ff" },
    { id: "hiburan", label: "Seni & Hiburan", color: "#d97706", soft: "#fffbeb" },
  ];

  const CATEGORY_MAP = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

  function isoDateOffset(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  // DOM References
  const el = {
    todayLabel: document.getElementById("todayLabel"),
    printTimestamp: document.getElementById("printTimestamp"),
    copyAllBtn: document.getElementById("copyAllBtn"),
    printBtn: document.getElementById("printBtn"),

    statTotal: document.getElementById("statTotal"),
    statUpcoming: document.getElementById("statUpcoming"),
    statDone: document.getElementById("statDone"),
    statDestinations: document.getElementById("statDestinations"),

    form: document.getElementById("planForm"),
    formModeLabel: document.getElementById("formModeLabel"),
    formHeading: document.getElementById("formHeading"),
    editingBadge: document.getElementById("editingBadge"),
    planId: document.getElementById("planId"),
    inputNama: document.getElementById("inputNama"),
    inputTanggal: document.getElementById("inputTanggal"),
    inputWaktu: document.getElementById("inputWaktu"),
    inputDestinasi: document.getElementById("inputDestinasi"),
    inputCatatan: document.getElementById("inputCatatan"),
    categoryPicker: document.getElementById("categoryPicker"),
    submitBtn: document.getElementById("submitBtn"),
    submitBtnText: document.getElementById("submitBtnText"),
    cancelEditBtn: document.getElementById("cancelEditBtn"),

    dbStatusDot: document.getElementById("dbStatusDot"),
    dbStatusText: document.getElementById("dbStatusText"),

    errNama: document.getElementById("errNama"),
    errTanggal: document.getElementById("errTanggal"),
    errWaktu: document.getElementById("errWaktu"),
    errDestinasi: document.getElementById("errDestinasi"),

    viewCardBtn: document.getElementById("viewCardBtn"),
    viewTableBtn: document.getElementById("viewTableBtn"),
    searchInput: document.getElementById("searchInput"),
    filterStatus: document.getElementById("filterStatus"),
    filterCategory: document.getElementById("filterCategory"),
    sortBy: document.getElementById("sortBy"),
    resultCount: document.getElementById("resultCount"),
    resetFilterBtn: document.getElementById("resetFilterBtn"),
    clearDoneBtn: document.getElementById("clearDoneBtn"),

    plansContainer: document.getElementById("plansContainer"),
    tableWrapper: document.getElementById("tableWrapper"),
    plansTableBody: document.getElementById("plansTableBody"),
    emptyState: document.getElementById("emptyState"),
    emptyTitle: document.getElementById("emptyTitle"),
    emptyDesc: document.getElementById("emptyDesc"),
    restoreSampleBtn: document.getElementById("restoreSampleBtn"),
    toast: document.getElementById("toast"),
  };

  // App State
  let plans = [];
  let selectedCategory = CATEGORIES[0].id;
  let currentView = "card";
  let isLoading = true;
  let isSaving = false;
  let toastTimer = null;

  function setDbStatus(state, text) {
    el.dbStatusDot.className = `db-dot db-dot-${state}`;
    el.dbStatusText.textContent = text;
  }

  async function apiRequest(url, options = {}) {
    const res = await fetch(url, {
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Permintaan gagal (${res.status})`);
    }
    return data;
  }

  async function fetchPlans() {
    isLoading = true;
    setDbStatus("loading", "Memuat data dari database Neon Postgres...");
    render();
    try {
      const data = await apiRequest(API_URL, { method: "GET" });
      plans = Array.isArray(data.plans) ? data.plans : [];
      isLoading = false;
      setDbStatus("online", "Terhubung ke database Neon Postgres — data tersimpan permanen.");
      render();
    } catch (err) {
      isLoading = false;
      setDbStatus("error", "Gagal terhubung ke database API.");
      render();
      showToast(err.message || "Gagal memuat data dari database.");
    }
  }

  // Formatting Helpers
  function formatDateID(isoDate) {
    if (!isoDate) return "-";
    const [y, m, d] = isoDate.split("-").map(Number);
    const dateObj = new Date(y, m - 1, d);
    return dateObj.toLocaleDateString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }

  function formatShortDateID(isoDate) {
    if (!isoDate) return "-";
    const [y, m, d] = isoDate.split("-").map(Number);
    const dateObj = new Date(y, m - 1, d);
    return dateObj.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }

  function getScheduleDateTime(plan) {
    const [y, m, d] = (plan.tanggal || "1970-01-01").split("-").map(Number);
    const [hh, mm] = (plan.waktu || "00:00").split(":").map(Number);
    return new Date(y, m - 1, d, hh, mm);
  }

  function getStatusInfo(plan) {
    if (plan.selesai) {
      return { key: "done", label: "Selesai", cls: "badge-status-done" };
    }
    const todayStr = isoDateOffset(0);
    if (plan.tanggal === todayStr) {
      return { key: "today", label: "Hari Ini", cls: "badge-status-today" };
    }
    if (plan.tanggal > todayStr) {
      const diffMs =
        getScheduleDateTime({ ...plan, waktu: "00:00" }) -
        new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
      const diffDays = Math.round(diffMs / 86400000);
      const label = diffDays === 1 ? "Besok" : `${diffDays} hari lagi`;
      return { key: "upcoming", label, cls: "badge-status-upcoming" };
    }
    return { key: "past", label: "Lewat Jadwal", cls: "badge-status-past" };
  }

  function escapeHTML(str) {
    return String(str ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function showToast(message) {
    el.toast.textContent = message;
    el.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.remove("show");
    }, 2800);
  }

  function initDefaults() {
    const now = new Date();
    const formattedToday = now.toLocaleDateString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    el.todayLabel.textContent = formattedToday;
    el.printTimestamp.textContent = `Dicetak pada: ${formattedToday}`;
    el.inputTanggal.value = isoDateOffset(0);
    el.inputWaktu.value = "16:00";

    renderCategoryPicker();
    populateCategoryFilter();
  }

  function renderCategoryPicker() {
    el.categoryPicker.innerHTML = CATEGORIES.map(
      (cat) => `
      <button
        type="button"
        class="cat-chip ${cat.id === selectedCategory ? "active" : ""}"
        data-cat="${cat.id}"
        role="radio"
        aria-checked="${cat.id === selectedCategory}"
        style="--chip-color:${cat.color}; --chip-soft:${cat.soft};"
      >
        <span class="cat-dot"></span>
        <span>${escapeHTML(cat.label)}</span>
      </button>`
    ).join("");
  }

  function populateCategoryFilter() {
    const opts = CATEGORIES.map(
      (cat) => `<option value="${cat.id}">${escapeHTML(cat.label)}</option>`
    ).join("");
    el.filterCategory.insertAdjacentHTML("beforeend", opts);
  }

  function clearErrors() {
    [el.errNama, el.errTanggal, el.errWaktu, el.errDestinasi].forEach((n) => (n.textContent = ""));
    [el.inputNama, el.inputTanggal, el.inputWaktu, el.inputDestinasi].forEach((i) =>
      i.classList.remove("invalid")
    );
  }

  function validateForm() {
    clearErrors();
    let valid = true;

    if (!el.inputNama.value.trim()) {
      el.errNama.textContent = "Nama atau peserta wajib diisi.";
      el.inputNama.classList.add("invalid");
      valid = false;
    }
    if (!el.inputTanggal.value) {
      el.errTanggal.textContent = "Pilih tanggal bermain.";
      el.inputTanggal.classList.add("invalid");
      valid = false;
    }
    if (!el.inputWaktu.value) {
      el.errWaktu.textContent = "Pilih waktu bermain.";
      el.inputWaktu.classList.add("invalid");
      valid = false;
    }
    if (!el.inputDestinasi.value.trim()) {
      el.errDestinasi.textContent = "Destinasi atau lokasi wajib diisi.";
      el.inputDestinasi.classList.add("invalid");
      valid = false;
    }
    return valid;
  }

  function resetFormMode() {
    el.form.reset();
    clearErrors();
    el.planId.value = "";
    el.inputTanggal.value = isoDateOffset(0);
    el.inputWaktu.value = "16:00";
    selectedCategory = CATEGORIES[0].id;
    renderCategoryPicker();

    el.formModeLabel.textContent = "Formulir Baru";
    el.formHeading.textContent = "Tambah Rencana Main";
    el.submitBtnText.textContent = "Simpan Rencana";
    el.editingBadge.hidden = true;
    el.cancelEditBtn.hidden = true;
  }

  function setSavingState(saving, labelText) {
    isSaving = saving;
    el.submitBtn.disabled = saving;
    if (labelText) el.submitBtnText.textContent = labelText;
  }

  function startEdit(id) {
    const target = plans.find((p) => p.id === id);
    if (!target) return;

    clearErrors();
    el.planId.value = target.id;
    el.inputNama.value = target.nama;
    el.inputTanggal.value = target.tanggal;
    el.inputWaktu.value = target.waktu;
    el.inputDestinasi.value = target.destinasi;
    el.inputCatatan.value = target.catatan || "";
    selectedCategory = CATEGORY_MAP[target.kategori] ? target.kategori : CATEGORIES[0].id;
    renderCategoryPicker();

    el.formModeLabel.textContent = "Perbarui Agenda";
    el.formHeading.textContent = "Edit Rencana Main";
    el.submitBtnText.textContent = "Simpan Perubahan";
    el.editingBadge.hidden = false;
    el.cancelEditBtn.hidden = false;

    el.inputNama.focus();
    el.form.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function getFilteredPlans() {
    const query = el.searchInput.value.trim().toLowerCase();
    const statusFilter = el.filterStatus.value;
    const catFilter = el.filterCategory.value;
    const sortMode = el.sortBy.value;

    const filtered = plans.filter((plan) => {
      const status = getStatusInfo(plan);
      if (statusFilter === "upcoming" && (plan.selesai || status.key === "past")) return false;
      if (statusFilter === "today" && (plan.selesai || status.key !== "today")) return false;
      if (statusFilter === "done" && !plan.selesai) return false;
      if (catFilter !== "all" && plan.kategori !== catFilter) return false;

      if (query) {
        const hay = `${plan.nama} ${plan.destinasi} ${plan.catatan || ""} ${
          CATEGORY_MAP[plan.kategori]?.label || ""
        }`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (sortMode === "soonest") {
        if (a.selesai !== b.selesai) return a.selesai ? 1 : -1;
        return getScheduleDateTime(a) - getScheduleDateTime(b);
      }
      if (sortMode === "latest") {
        return getScheduleDateTime(b) - getScheduleDateTime(a);
      }
      if (sortMode === "newest") {
        return (b.createdAt || 0) - (a.createdAt || 0);
      }
      if (sortMode === "name") {
        return a.nama.localeCompare(b.nama, "id");
      }
      return 0;
    });

    return filtered;
  }

  function updateStats() {
    const total = plans.length;
    const done = plans.filter((p) => p.selesai).length;
    const todayStr = isoDateOffset(0);
    const upcoming = plans.filter((p) => !p.selesai && p.tanggal >= todayStr).length;
    const uniqueDest = new Set(plans.map((p) => p.destinasi.trim().toLowerCase()).filter(Boolean)).size;

    el.statTotal.textContent = String(total);
    el.statUpcoming.textContent = String(upcoming);
    el.statDone.textContent = String(done);
    el.statDestinations.textContent = String(uniqueDest);
    el.clearDoneBtn.hidden = done === 0;
  }

  function render() {
    updateStats();

    if (isLoading) {
      el.resultCount.textContent = "Memuat data dari database...";
      el.plansContainer.hidden = false;
      el.tableWrapper.hidden = true;
      el.emptyState.hidden = true;
      el.plansContainer.innerHTML = `<div class="loading-state" style="grid-column:1/-1;">Mengambil jadwal terbaru dari Neon Postgres...</div>`;
      return;
    }

    const list = getFilteredPlans();
    const hasFilters =
      el.searchInput.value.trim() !== "" ||
      el.filterStatus.value !== "all" ||
      el.filterCategory.value !== "all";

    el.resetFilterBtn.hidden = !hasFilters;
    el.resultCount.textContent =
      list.length === plans.length
        ? `Menampilkan ${list.length} rencana`
        : `Menampilkan ${list.length} dari ${plans.length} rencana`;

    if (list.length === 0) {
      el.plansContainer.hidden = true;
      el.tableWrapper.hidden = true;
      el.emptyState.hidden = false;

      if (plans.length === 0) {
        el.emptyTitle.textContent = "Belum ada rencana bermain";
        el.emptyDesc.textContent =
          "Silakan isi formulir di sebelah kiri untuk menambahkan jadwal bermain dan destinasi pertama Anda ke database.";
        el.restoreSampleBtn.hidden = false;
      } else {
        el.emptyTitle.textContent = "Tidak ada rencana yang cocok";
        el.emptyDesc.textContent =
          "Coba ubah kata kunci pencarian atau reset filter untuk melihat jadwal lainnya.";
        el.restoreSampleBtn.hidden = true;
      }
      return;
    }

    el.emptyState.hidden = true;

    if (currentView === "card") {
      el.plansContainer.hidden = false;
      el.tableWrapper.hidden = true;
      el.plansContainer.innerHTML = list.map(renderCardHTML).join("");
    } else {
      el.plansContainer.hidden = true;
      el.tableWrapper.hidden = false;
      el.plansTableBody.innerHTML = list.map(renderRowHTML).join("");
    }
  }

  function renderCardHTML(plan) {
    const cat = CATEGORY_MAP[plan.kategori] || CATEGORIES[0];
    const status = getStatusInfo(plan);
    const noteHTML = plan.catatan
      ? `<p class="card-note">${escapeHTML(plan.catatan)}</p>`
      : "";

    return `
      <article class="plan-card ${plan.selesai ? "is-done" : ""}" style="--card-accent:${cat.color}; --card-soft:${cat.soft};">
        <div class="card-top">
          <span class="badge badge-cat">
            <span class="badge-dot"></span>
            ${escapeHTML(cat.label)}
          </span>
          <span class="badge ${status.cls}">${escapeHTML(status.label)}</span>
        </div>

        <h4 class="card-name">${escapeHTML(plan.nama)}</h4>

        <div class="card-details">
          <div class="detail-row">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
            <span>${escapeHTML(formatDateID(plan.tanggal))} &middot; <strong>${escapeHTML(plan.waktu)} WIB</strong></span>
          </div>
          <div class="detail-row">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
            <span class="card-destination">${escapeHTML(plan.destinasi)}</span>
          </div>
        </div>

        ${noteHTML}

        <div class="card-actions">
          <button type="button" class="icon-btn btn-check ${plan.selesai ? "checked" : ""}" data-action="toggle" data-id="${escapeHTML(plan.id)}">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
            <span>${plan.selesai ? "Batalkan" : "Selesai"}</span>
          </button>
          <div class="action-group">
            <button type="button" class="icon-btn" data-action="copy" data-id="${escapeHTML(plan.id)}" title="Salin detail rencana">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
            </button>
            <button type="button" class="icon-btn btn-edit" data-action="edit" data-id="${escapeHTML(plan.id)}" title="Edit rencana">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
            </button>
            <button type="button" class="icon-btn btn-del" data-action="delete" data-id="${escapeHTML(plan.id)}" title="Hapus rencana">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
            </button>
          </div>
        </div>
      </article>
    `;
  }

  function renderRowHTML(plan, index) {
    const cat = CATEGORY_MAP[plan.kategori] || CATEGORIES[0];
    const status = getStatusInfo(plan);
    return `
      <tr class="${plan.selesai ? "is-done" : ""}">
        <td class="col-num">${index + 1}</td>
        <td class="col-name">
          <div class="table-name">${escapeHTML(plan.nama)}</div>
          ${plan.catatan ? `<div class="table-note">${escapeHTML(plan.catatan)}</div>` : ""}
        </td>
        <td class="col-schedule">
          <strong>${escapeHTML(formatShortDateID(plan.tanggal))}</strong>
          <span class="table-sub">Pukul ${escapeHTML(plan.waktu)} WIB</span>
        </td>
        <td class="col-dest">
          <div class="table-dest">${escapeHTML(plan.destinasi)}</div>
          <span class="badge badge-cat table-badge" style="--card-accent:${cat.color}; --card-soft:${cat.soft};">
            <span class="badge-dot"></span>
            ${escapeHTML(cat.label)}
          </span>
        </td>
        <td><span class="badge ${status.cls}">${escapeHTML(status.label)}</span></td>
        <td class="col-actions">
          <div class="table-action-group">
            <button type="button" class="icon-btn icon-only btn-check ${plan.selesai ? "checked" : ""}" data-action="toggle" data-id="${escapeHTML(plan.id)}" title="${plan.selesai ? "Batalkan selesai" : "Tandai selesai"}" aria-label="Tandai selesai">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
            </button>
            <button type="button" class="icon-btn icon-only btn-edit" data-action="edit" data-id="${escapeHTML(plan.id)}" title="Edit rencana" aria-label="Edit rencana">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
            </button>
            <button type="button" class="icon-btn icon-only btn-del" data-action="delete" data-id="${escapeHTML(plan.id)}" title="Hapus rencana" aria-label="Hapus rencana">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
            </button>
          </div>
        </td>
      </tr>
    `;
  }

  function formatPlanText(plan) {
    const cat = CATEGORY_MAP[plan.kategori] || CATEGORIES[0];
    const lines = [
      `• ${plan.nama} (${cat.label})`,
      `  Jadwal   : ${formatDateID(plan.tanggal)}, pukul ${plan.waktu} WIB`,
      `  Destinasi: ${plan.destinasi}`,
    ];
    if (plan.catatan) lines.push(`  Catatan  : ${plan.catatan}`);
    return lines.join("\n");
  }

  async function copyText(text, successMsg) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMsg);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      showToast(successMsg);
    }
  }

  async function handleActionClick(event) {
    const btn = event.target.closest("[data-action]");
    if (!btn) return;
    const { action, id } = btn.dataset;
    const idx = plans.findIndex((p) => p.id === id);
    if (idx === -1) return;

    if (action === "edit") {
      startEdit(id);
      return;
    }
    if (action === "copy") {
      const text = `Agenda main:\n${formatPlanText(plans[idx])}`;
      copyText(text, "Detail rencana berhasil disalin.");
      return;
    }

    btn.disabled = true;
    try {
      if (action === "toggle") {
        const nextDone = !plans[idx].selesai;
        const data = await apiRequest(`${API_URL}?id=${encodeURIComponent(id)}`, {
          method: "PATCH",
          body: JSON.stringify({ id, selesai: nextDone }),
        });
        plans[idx] = data.plan;
        render();
        showToast(nextDone ? "Rencana ditandai selesai." : "Rencana diaktifkan kembali.");
      } else if (action === "delete") {
        const removed = plans[idx];
        await apiRequest(`${API_URL}?id=${encodeURIComponent(id)}`, {
          method: "DELETE",
        });
        plans = plans.filter((p) => p.id !== id);
        if (el.planId.value === id) resetFormMode();
        render();
        showToast(`"${removed.nama}" telah dihapus dari database.`);
      }
    } catch (err) {
      btn.disabled = false;
      showToast(err.message || "Terjadi kesalahan saat mengakses database.");
    }
  }

  // Event Listeners
  el.categoryPicker.addEventListener("click", (e) => {
    const chip = e.target.closest(".cat-chip");
    if (!chip) return;
    selectedCategory = chip.dataset.cat;
    renderCategoryPicker();
  });

  el.form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (isSaving || !validateForm()) return;

    const editingId = el.planId.value;
    const payload = {
      nama: el.inputNama.value.trim(),
      tanggal: el.inputTanggal.value,
      waktu: el.inputWaktu.value,
      destinasi: el.inputDestinasi.value.trim(),
      kategori: selectedCategory,
      catatan: el.inputCatatan.value.trim(),
    };

    setSavingState(true, editingId ? "Menyimpan perubahan..." : "Menyimpan ke database...");
    try {
      if (editingId) {
        const data = await apiRequest(`${API_URL}?id=${encodeURIComponent(editingId)}`, {
          method: "PATCH",
          body: JSON.stringify({ id: editingId, ...payload }),
        });
        const idx = plans.findIndex((p) => p.id === editingId);
        if (idx !== -1) plans[idx] = data.plan;
        showToast("Perubahan rencana berhasil disimpan ke database.");
      } else {
        const data = await apiRequest(API_URL, {
          method: "POST",
          body: JSON.stringify(payload),
        });
        plans.unshift(data.plan);
        showToast("Rencana bermain baru berhasil disimpan ke database.");
      }
      resetFormMode();
      render();
      setDbStatus("online", "Terhubung ke database Neon Postgres — data tersimpan permanen.");
    } catch (err) {
      showToast(err.message || "Gagal menyimpan rencana ke database.");
      el.submitBtnText.textContent = editingId ? "Simpan Perubahan" : "Simpan Rencana";
    } finally {
      setSavingState(false);
    }
  });

  el.cancelEditBtn.addEventListener("click", resetFormMode);

  el.plansContainer.addEventListener("click", handleActionClick);
  el.plansTableBody.addEventListener("click", handleActionClick);

  el.viewCardBtn.addEventListener("click", () => {
    currentView = "card";
    el.viewCardBtn.classList.add("active");
    el.viewTableBtn.classList.remove("active");
    render();
  });

  el.viewTableBtn.addEventListener("click", () => {
    currentView = "table";
    el.viewTableBtn.classList.add("active");
    el.viewCardBtn.classList.remove("active");
    render();
  });

  [el.searchInput, el.filterStatus, el.filterCategory, el.sortBy].forEach((node) => {
    node.addEventListener("input", render);
    node.addEventListener("change", render);
  });

  el.resetFilterBtn.addEventListener("click", () => {
    el.searchInput.value = "";
    el.filterStatus.value = "all";
    el.filterCategory.value = "all";
    render();
  });

  el.clearDoneBtn.addEventListener("click", async () => {
    el.clearDoneBtn.disabled = true;
    try {
      const data = await apiRequest(API_URL, {
        method: "POST",
        body: JSON.stringify({ action: "clearDone" }),
      });
      plans = plans.filter((p) => !p.selesai);
      render();
      showToast(`${data.deletedCount ?? 0} rencana selesai telah dihapus dari database.`);
    } catch (err) {
      showToast(err.message || "Gagal menghapus rencana selesai.");
    } finally {
      el.clearDoneBtn.disabled = false;
    }
  });

  el.restoreSampleBtn.addEventListener("click", async () => {
    el.restoreSampleBtn.disabled = true;
    try {
      const data = await apiRequest(API_URL, {
        method: "POST",
        body: JSON.stringify({ action: "seed" }),
      });
      plans = Array.isArray(data.plans) ? data.plans : [];
      render();
      showToast("Contoh jadwal berhasil dimuat ke database.");
    } catch (err) {
      showToast(err.message || "Gagal memuat contoh jadwal.");
    } finally {
      el.restoreSampleBtn.disabled = false;
    }
  });

  el.copyAllBtn.addEventListener("click", () => {
    const active = plans
      .filter((p) => !p.selesai)
      .sort((a, b) => getScheduleDateTime(a) - getScheduleDateTime(b));

    if (active.length === 0) {
      showToast("Tidak ada jadwal aktif untuk disalin.");
      return;
    }

    const body = active.map(formatPlanText).join("\n\n");
    copyText(
      `Rencana Bermain & Hangout — main\n\n${body}`,
      `${active.length} jadwal aktif disalin ke clipboard.`
    );
  });

  el.printBtn.addEventListener("click", () => {
    window.print();
  });

  // Boot
  initDefaults();
  fetchPlans();
})();
