/* ==========================================================================
   RadarAI — vip-system.js
   Sistem Langganan VIP (QRIS + Transfer Bank + Unlock Sinyal AI + Admin Mode)
   ========================================================================== */

(function () {
  // UBAH DATA REKENING & WHATSAPP ADMIN DI SINI
  const MERCHANT_CONFIG = {
    whatsappAdmin: "6281234567890", // Ganti dengan nomor WA kamu (format 628xxx)
    qrisMerchantName: "RADARAI OFFICIAL",
    banks: {
      BCA: { bank: "Bank BCA", noRek: "1234567890", atasNama: "FIRDAUS" },
      BRI: { bank: "Bank BRI", noRek: "098765432101234", atasNama: "FIRDAUS" },
      MANDIRI: { bank: "Bank Mandiri", noRek: "1400012345678", atasNama: "FIRDAUS" },
    },
    plans: [
      { id: "weekly", name: "VIP Mingguan", durationLabel: "7 Hari", price: 29000, badge: "Hemat" },
      { id: "monthly", name: "VIP Bulanan", durationLabel: "30 Hari", price: 79000, badge: "Terlaris" },
      { id: "lifetime", name: "VIP Sultan", durationLabel: "Selamanya", price: 249000, badge: "Sekali Bayar" },
    ],
  };

  const STORAGE_VIP_KEY = "radarai_vip_subscription_v1";
  const STORAGE_DEVICE_KEY = "radarai_device_id_v1";

  let selectedPlanId = "monthly";
  let selectedPayMethod = "QRIS";
  let activeInvoiceOrder = null;
  let countdownTimerId = null;
  let pollingTimerId = null;
  let adminTapCount = 0;

  function getDeviceId() {
    let id = localStorage.getItem(STORAGE_DEVICE_KEY);
    if (!id) {
      id = `DEV-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
      localStorage.setItem(STORAGE_DEVICE_KEY, id);
    }
    return id;
  }

  function getVipStatus() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_VIP_KEY) || "null");
      if (!raw || !raw.active) return { active: false };
      if (raw.expiresAt && Date.now() > Number(raw.expiresAt)) {
        localStorage.removeItem(STORAGE_VIP_KEY);
        return { active: false };
      }
      return raw;
    } catch {
      return { active: false };
    }
  }

  function activateVipLocally(planId, orderId, customDays) {
    const planObj = MERCHANT_CONFIG.plans.find((p) => p.id === planId) || MERCHANT_CONFIG.plans[1];
    const days = customDays || (planId === "weekly" ? 7 : planId === "lifetime" ? 3650 : 30);
    const data = {
      active: true,
      planId: planObj.id,
      planName: planObj.name,
      orderId: orderId || `MANUAL-${Date.now()}`,
      activatedAt: Date.now(),
      expiresAt: Date.now() + days * 86400 * 1000,
    };
    localStorage.setItem(STORAGE_VIP_KEY, JSON.stringify(data));
    applyVipGateState();
  }

  /* ========================================================================
     1. KUNCI & BUKA SINYAL AI SECARA OTOMATIS SESUAI STATUS VIP
     ======================================================================== */
  function applyVipGateState() {
    const vip = getVipStatus();
    const isVip = Boolean(vip.active);

    document.body.classList.toggle("vip-unlocked", isVip);
    document.body.classList.toggle("vip-locked", !isVip);

    // Update Tombol VIP di Topbar
    const topBtn = document.getElementById("vipTopbarBtn");
    if (topBtn) {
      if (isVip) {
        topBtn.innerHTML = `👑 VIP AKTIF`;
        topBtn.className = "vip-top-btn active";
      } else {
        topBtn.innerHTML = `👑 Buka VIP`;
        topBtn.className = "vip-top-btn locked";
      }
    }

    // Pasang overlay kunci di kotak Sinyal Entry/TP/SL jika belum VIP
    const signalCard = document.getElementById("brokerSignalCard");
    if (signalCard) {
      let overlay = document.getElementById("vipSignalLockOverlay");
      if (!isVip) {
        if (!overlay) {
          overlay = document.createElement("div");
          overlay.id = "vipSignalLockOverlay";
          overlay.className = "vip-lock-overlay";
          overlay.innerHTML = `
            <div class="vip-lock-box">
              <span class="vip-crown-tag">👑 SINYAL AI TERKUNCI</span>
              <strong>Buka Area Entry, Target Profit (TP) & Stop Loss (SL)</strong>
              <p>Akses sinyal akurat Emas, Forex, Indeks & Kripto instan via QRIS atau Transfer Bank.</p>
              <button type="button" class="vip-unlock-cta" onclick="openVipCheckoutModal()">
                🔓 Aktifkan RadarAI VIP (Mulai Rp 29rb)
              </button>
            </div>
          `;
          signalCard.style.position = "relative";
          signalCard.appendChild(overlay);
        }
      } else if (overlay) {
        overlay.remove();
      }
    }

    // Pasang overlay kunci di panel Konsensus Multi-AI
    const aiCard = document.querySelector(".ai-card");
    if (aiCard) {
      let aiOverlay = document.getElementById("vipAiPanelLock");
      if (!isVip) {
        if (!aiOverlay) {
          aiOverlay = document.createElement("div");
          aiOverlay.id = "vipAiPanelLock";
          aiOverlay.className = "vip-lock-overlay compact";
          aiOverlay.innerHTML = `
            <div class="vip-lock-box">
              <span class="vip-crown-tag">👑 ANALISIS AI PRO</span>
              <strong>Buka Prediksi Arah & Skor Peluang AI</strong>
              <button type="button" class="vip-unlock-cta" onclick="openVipCheckoutModal()">
                👑 Upgrade VIP Sekarang
              </button>
            </div>
          `;
          aiCard.style.position = "relative";
          aiCard.appendChild(aiOverlay);
        }
      } else if (aiOverlay) {
        aiOverlay.remove();
      }
    }
  }

  /* ========================================================================
     2. MODAL CHECKOUT VIP (PILIH PAKET + QRIS + TRANSFER BANK + VOUCHER)
     ======================================================================== */
  function ensureVipModalDom() {
    if (document.getElementById("vipCheckoutModal")) return;

    const modalHtml = `
      <div id="vipCheckoutModal" class="modal-backdrop" style="display:none;" onclick="if(event.target===this) closeVipCheckoutModal()">
        <div class="modal-window glass-panel vip-modal-shell" style="max-width:500px;">
          <div class="modal-top-bar">
            <strong id="vipModalHeaderTitle" onclick="handleVipAdminSecretTap()" style="font-size:15px;color:#fbbf24;cursor:pointer;">
              👑 Langganan RadarAI VIP
            </strong>
            <button type="button" class="close-modal-btn" onclick="closeVipCheckoutModal()">✕ Tutup</button>
          </div>

          <div class="modal-body-scroll" id="vipModalScrollBody" style="display:flex;flex-direction:column;gap:12px;">
            <!-- Status VIP Aktif (Jika Sudah Berlangganan) -->
            <div id="vipActiveStatusBanner" style="display:none;padding:12px;border-radius:14px;background:rgba(16,185,129,0.18);border:1px solid rgba(52,211,153,0.45);color:#6ee7b7;font-size:12.5px;"></div>

            <!-- Step 1: Pilih Paket & Metode Pembayaran -->
            <div id="vipStepSelect">
              <div style="font-size:12px;color:#cbd5e1;margin-bottom:6px;font-weight:700;">1. Pilih Paket Sinyal AI VIP:</div>
              <div id="vipPlansGrid" class="vip-plans-grid"></div>

              <div style="font-size:12px;color:#cbd5e1;margin:12px 0 6px;font-weight:700;">2. Pilih Metode Pembayaran:</div>
              <div class="vip-methods-grid">
                <button type="button" class="vip-method-btn active" data-method="QRIS" onclick="selectVipPayMethod('QRIS', this)">
                  📱 QRIS Instan<small>DANA • GoPay • OVO • M-Banking</small>
                </button>
                <button type="button" class="vip-method-btn" data-method="BCA" onclick="selectVipPayMethod('BCA', this)">
                  🏦 Transfer BCA<small>Verifikasi Cepat</small>
                </button>
                <button type="button" class="vip-method-btn" data-method="BRI" onclick="selectVipPayMethod('BRI', this)">
                  🏦 Transfer BRI<small>BRImo / ATM</small>
                </button>
                <button type="button" class="vip-method-btn" data-method="MANDIRI" onclick="selectVipPayMethod('MANDIRI', this)">
                  🏦 Transfer Mandiri<small>Livin' / ATM</small>
                </button>
              </div>

              <button type="button" id="btnCreateVipOrder" onclick="createVipInvoice()" style="width:100%;margin-top:12px;padding:13px;border-radius:14px;border:none;background:linear-gradient(135deg,#d97706,#f59e0b);color:#090d1c;font-size:13.5px;font-weight:800;cursor:pointer;box-shadow:0 8px 24px rgba(245,158,11,0.35);">
                💳 Lanjut ke Pembayaran →
              </button>

              <!-- Input Kode Voucher / Aktivasi Cepat -->
              <div style="margin-top:12px;padding-top:10px;border-top:1px solid rgba(129,140,248,0.2);">
                <div style="font-size:11px;color:#94a3b8;margin-bottom:5px;">Punya Kode Aktivasi VIP dari Admin?</div>
                <div style="display:flex;gap:6px;">
                  <input type="text" id="vipVoucherInput" placeholder="Masukkan kode VIP (contoh: VIP-PRO-30)" style="flex:1;min-height:38px;border-radius:12px;background:#060914;border:1px solid rgba(129,140,248,0.3);color:#fff;padding:0 12px;font-size:12px;font-weight:700;" />
                  <button type="button" onclick="redeemVipVoucherCode()" style="padding:0 14px;border-radius:12px;border:none;background:#2563eb;color:#fff;font-size:12px;font-weight:800;cursor:pointer;">Aktifkan</button>
                </div>
              </div>
            </div>

            <!-- Step 2: Layar Pembayaran QRIS / Rekening Bank -->
            <div id="vipStepInvoice" style="display:none;"></div>

            <!-- Panel Rahasia Admin (Muncul Jika Judul Diklik 5x) -->
            <div id="vipAdminBox" style="display:none;padding:12px;border-radius:14px;background:rgba(30,41,59,0.9);border:1px solid rgba(251,191,36,0.45);">
              <strong style="font-size:12.5px;color:#fbbf24;display:block;margin-bottom:6px;">🔐 Panel Admin RadarAI VIP</strong>
              <input type="password" id="vipAdminPinInput" placeholder="Masukkan PIN Admin" style="width:100%;min-height:36px;border-radius:10px;background:#060914;border:1px solid #475569;color:#fff;padding:0 10px;font-size:12px;margin-bottom:6px;" />
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" onclick="adminApproveCurrentOrder()" style="flex:1;padding:8px;border-radius:10px;border:none;background:#10b981;color:#fff;font-size:11.5px;font-weight:800;cursor:pointer;">✅ Setujui Order Ini</button>
                <button type="button" onclick="adminGenerateVoucher()" style="flex:1;padding:8px;border-radius:10px;border:none;background:#6d28d9;color:#fff;font-size:11.5px;font-weight:800;cursor:pointer;">🎟️ Buat Kode VIP</button>
              </div>
              <div id="vipAdminOutput" style="font-size:11.5px;color:#fde68a;margin-top:6px;font-weight:700;"></div>
            </div>
          </div>
        </div>
      </div>
    `;

    document.body.insertAdjacentHTML("beforeend", modalHtml);
    renderVipPlansList();
  }

  function renderVipPlansList() {
    const grid = document.getElementById("vipPlansGrid");
    if (!grid) return;
    grid.innerHTML = MERCHANT_CONFIG.plans
      .map(
        (p) => `
        <div class="vip-plan-card ${p.id === selectedPlanId ? "active" : ""}" onclick="selectVipPlan('${p.id}')">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong style="font-size:13px;color:#ffffff;">${p.name}</strong>
            <span style="font-size:10px;padding:2px 8px;border-radius:99px;background:rgba(245,158,11,0.22);color:#fbbf24;font-weight:800;">${p.badge}</span>
          </div>
          <div style="margin-top:4px;display:flex;align-items:baseline;justify-content:space-between;">
            <strong class="mono-num" style="font-size:16px;color:#fbbf24;">Rp ${p.price.toLocaleString("id-ID")}</strong>
            <span style="font-size:11px;color:#94a3b8;">Masa aktif ${p.durationLabel}</span>
          </div>
        </div>
      `
      )
      .join("");
  }

  window.selectVipPlan = function (planId) {
    selectedPlanId = planId;
    renderVipPlansList();
  };

  window.selectVipPayMethod = function (method, btn) {
    selectedPayMethod = method;
    document.querySelectorAll(".vip-method-btn").forEach((b) => b.classList.remove("active"));
    if (btn) btn.classList.add("active");
  };

  window.openVipCheckoutModal = function () {
    ensureVipModalDom();
    const modal = document.getElementById("vipCheckoutModal");
    const stepSel = document.getElementById("vipStepSelect");
    const stepInv = document.getElementById("vipStepInvoice");
    const statusBanner = document.getElementById("vipActiveStatusBanner");

    if (stepSel) stepSel.style.display = "block";
    if (stepInv) stepInv.style.display = "none";

    const vip = getVipStatus();
    if (statusBanner) {
      if (vip.active) {
        const expDate = new Date(vip.expiresAt).toLocaleDateString("id-ID", {
          day: "numeric",
          month: "short",
          year: "numeric",
        });
        statusBanner.style.display = "block";
        statusBanner.innerHTML = `✅ <strong>Status Kamu: ${vip.planName}</strong> — Sinyal AI terbuka penuh hingga <strong>${expDate}</strong>.`;
      } else {
        statusBanner.style.display = "none";
      }
    }

    if (modal) modal.style.display = "flex";
  };

  window.closeVipCheckoutModal = function () {
    const modal = document.getElementById("vipCheckoutModal");
    if (modal) modal.style.display = "none";
    if (countdownTimerId) clearInterval(countdownTimerId);
    if (pollingTimerId) clearInterval(pollingTimerId);
  };

  /* ========================================================================
     3. PROSES INVOICE QRIS & TRANSFER BANK + POLLING OTOMATIS
     ======================================================================== */
  window.createVipInvoice = async function () {
    const btn = document.getElementById("btnCreateVipOrder");
    if (btn) {
      btn.disabled = true;
      btn.textContent = "⏳ Menyiapkan Tagihan...";
    }

    try {
      const res = await fetch("/api/vip-payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          planId: selectedPlanId,
          method: selectedPayMethod,
          deviceId: getDeviceId(),
        }),
      });
      const json = await res.json();
      if (json?.ok && json.order) {
        activeInvoiceOrder = json.order;
        renderInvoiceScreen(json.order);
        startOrderStatusWatcher(json.order);
      } else {
        if (json?.error === "LOGIN_REQUIRED") {
          alert(json.message || "Masuk dengan Google dulu untuk berlangganan VIP.");
          if (typeof window.triggerOptionalLogin === "function") window.triggerOptionalLogin();
        } else {
          alert(json?.error && json.error !== "SERVER_ERROR" ? json.error : "Gagal membuat tagihan. Silakan coba lagi.");
        }
      }
    } catch {
      alert("Koneksi terganggu. Periksa jaringan internet kamu.");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "💳 Lanjut ke Pembayaran →";
      }
    }
  };

  function renderInvoiceScreen(order) {
    const stepSel = document.getElementById("vipStepSelect");
    const stepInv = document.getElementById("vipStepInvoice");
    if (!stepInv) return;

    if (stepSel) stepSel.style.display = "none";
    stepInv.style.display = "block";

    const isQris = order.method === "QRIS";
    const bankInfo = MERCHANT_CONFIG.banks[order.method] || MERCHANT_CONFIG.banks.BCA;
    const totalFmt = `Rp ${Number(order.totalAmount).toLocaleString("id-ID")}`;

    const waText = encodeURIComponent(
      `Halo Admin RadarAI, saya sudah bayar langganan *${order.planName}*.\n• Order ID: ${order.orderId}\n• Metode: ${order.method}\n• Total: ${totalFmt}\n• Device ID: ${order.deviceId}\nMohon aktifkan akses VIP saya.`
    );
    const waLink = `https://wa.me/${MERCHANT_CONFIG.whatsappAdmin}?text=${waText}`;

    stepInv.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <button type="button" onclick="openVipCheckoutModal()" style="background:none;border:none;color:#93c5fd;font-size:12px;font-weight:700;cursor:pointer;">← Ganti Paket/Metode</button>
        <span id="vipCountdownBadge" style="font-size:11px;padding:3px 9px;border-radius:99px;background:rgba(244,63,94,0.2);color:#fda4af;font-weight:800;">⏱ 15:00</span>
      </div>

      <div style="padding:12px;border-radius:16px;background:rgba(6,9,20,0.9);border:1px solid rgba(245,158,11,0.38);text-align:center;">
        <div style="font-size:11px;color:#94a3b8;">Total Pembayaran Tepat (Termasuk Kode Unik):</div>
        <div style="display:flex;align-items:center;justify-content:center;gap:8px;margin:4px 0;">
          <strong class="mono-num" style="font-size:22px;color:#fbbf24;">${totalFmt}</strong>
          <button type="button" onclick="copyTextQuick('${order.totalAmount}', this)" style="padding:4px 9px;border-radius:8px;border:none;background:#1e293b;color:#fff;font-size:11px;font-weight:700;cursor:pointer;">Salin</button>
        </div>
        <div style="font-size:11px;color:#cbd5e1;">Order ID: <strong>${order.orderId}</strong> • ${order.planName}</div>
      </div>

      ${
        isQris
          ? `
        <div style="margin-top:10px;padding:14px;border-radius:16px;background:#ffffff;color:#0f172a;text-align:center;">
          <strong style="display:block;font-size:13px;margin-bottom:6px;">SCAN QRIS — ${MERCHANT_CONFIG.qrisMerchantName}</strong>
          <img src="${order.qrUrl}" alt="QRIS RadarAI VIP" style="width:210px;height:210px;margin:0 auto;display:block;border-radius:10px;" />
          <span style="display:block;font-size:11px;color:#475569;margin-top:6px;">Mendukung DANA, GoPay, OVO, ShopeePay, BCA, BRI, Mandiri & Semua Bank</span>
        </div>`
          : `
        <div style="margin-top:10px;padding:14px;border-radius:16px;background:rgba(15,23,42,0.92);border:1px solid rgba(129,140,248,0.35);">
          <div style="font-size:11px;color:#94a3b8;">Transfer ke Rekening Resmi:</div>
          <strong style="display:block;font-size:15px;color:#ffffff;margin:2px 0;">${bankInfo.bank}</strong>
          <div style="display:flex;align-items:center;justify-content:space-between;background:#060914;padding:9px 12px;border-radius:11px;margin:6px 0;">
            <strong class="mono-num" style="font-size:16px;color:#60a5fa;">${bankInfo.noRek}</strong>
            <button type="button" onclick="copyTextQuick('${bankInfo.noRek}', this)" style="padding:5px 10px;border-radius:8px;border:none;background:#2563eb;color:#fff;font-size:11px;font-weight:800;cursor:pointer;">Salin Rek</button>
          </div>
          <div style="font-size:12px;color:#cbd5e1;">Atas Nama: <strong>${bankInfo.atasNama}</strong></div>
        </div>`
      }

      <div id="vipCheckStatusMsg" style="margin-top:10px;font-size:11.5px;color:#93c5fd;text-align:center;font-weight:600;">
        🔄 Sistem memantau pembayaran otomatis...
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px;">
        <button type="button" onclick="checkVipOrderNow()" style="padding:11px 8px;border-radius:13px;border:none;background:linear-gradient(135deg,#059669,#10b981);color:#fff;font-size:12px;font-weight:800;cursor:pointer;">
          ✅ Saya Sudah Bayar
        </button>
        <a href="${waLink}" target="_blank" rel="noopener noreferrer" style="display:flex;align-items:center;justify-content:center;padding:11px 8px;border-radius:13px;background:rgba(37,99,235,0.22);border:1px solid rgba(129,140,248,0.4);color:#ffffff;text-decoration:none;font-size:12px;font-weight:800;">
          💬 Kirim Bukti WA
        </a>
      </div>
    `;

    // Hitung mundur 15 menit
    if (countdownTimerId) clearInterval(countdownTimerId);
    let remainSec = 15 * 60;
    countdownTimerId = setInterval(() => {
      remainSec--;
      const badge = document.getElementById("vipCountdownBadge");
      if (!badge || remainSec <= 0) {
        clearInterval(countdownTimerId);
        return;
      }
      const m = String(Math.floor(remainSec / 60)).padStart(2, "0");
      const s = String(remainSec % 60).padStart(2, "0");
      badge.textContent = `⏱ ${m}:${s}`;
    }, 1000);
  }

  function startOrderStatusWatcher(order) {
    if (pollingTimerId) clearInterval(pollingTimerId);

    // 2. Pantau berkala lewat API server setiap 5 detik
    pollingTimerId = setInterval(() => {
      checkVipOrderNow(true);
    }, 5000);
  }

  window.checkVipOrderNow = async function (silent = false) {
    if (!activeInvoiceOrder) return;
    const msgEl = document.getElementById("vipCheckStatusMsg");
    if (!silent && msgEl) msgEl.textContent = "⏳ Memeriksa status pembayaran...";

    try {
      const res = await fetch(`/api/vip-payment?action=status&orderId=${encodeURIComponent(activeInvoiceOrder.orderId)}`);
      const json = await res.json();
      if (json?.ok && json.order?.status === "PAID") {
        handleOrderPaidSuccess(json.order);
      } else if (!silent && msgEl) {
        msgEl.textContent = "⏳ Pembayaran masih PENDING. Jika sudah transfer, klik 'Kirim Bukti WA' agar langsung diaktifkan.";
      }
    } catch {}
  };

  function handleOrderPaidSuccess(order) {
    if (pollingTimerId) clearInterval(pollingTimerId);
    if (countdownTimerId) clearInterval(countdownTimerId);
    activateVipLocally(order.planId || selectedPlanId, order.orderId, order.days);
    refreshVipFromServer(); // status resmi dari server menimpa cache lokal
    closeVipCheckoutModal();
    alert(`🎉 Selamat! Pembayaran terverifikasi. Akses RadarAI VIP (${order.planName || "Aktif"}) sudah terbuka penuh!`);
  }

  window.copyTextQuick = function (text, btn) {
    if (navigator.clipboard) navigator.clipboard.writeText(String(text)).catch(() => {});
    if (btn) {
      const old = btn.textContent;
      btn.textContent = "✓";
      setTimeout(() => (btn.textContent = old), 1200);
    }
  };

  /* ========================================================================
     4. KODE VOUCHER & MODE ADMIN RAHASIA (TAP JUDUL MODAL 5X)
     ======================================================================== */
  window.redeemVipVoucherCode = async function () {
    const inp = document.getElementById("vipVoucherInput");
    const code = String(inp?.value || "").trim().toUpperCase();
    if (!code) return;
    try {
      const res = await fetch("/api/vip-payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "redeem", code }),
      });
      const json = await res.json();
      if (json?.error === "LOGIN_REQUIRED") {
        alert(json.message);
        if (typeof window.triggerOptionalLogin === "function") window.triggerOptionalLogin();
      } else if (json?.ok) {
        await refreshVipFromServer();
        closeVipCheckoutModal();
        alert("✅ Voucher berhasil diaktifkan!");
      } else {
        alert("❌ " + (json?.error || "Kode voucher tidak valid atau sudah dipakai."));
      }
    } catch {
      alert("Koneksi terganggu. Coba lagi.");
    }
  };

  window.handleVipAdminSecretTap = function () {
    adminTapCount++;
    if (adminTapCount >= 5) {
      adminTapCount = 0;
      const box = document.getElementById("vipAdminBox");
      if (box) box.style.display = box.style.display === "none" ? "block" : "none";
    }
  };

  async function adminCall(payload) {
    const secret = document.getElementById("vipAdminPinInput")?.value || "";
    const res = await fetch("/api/vip-payment", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Admin-Secret": secret },
      body: JSON.stringify(payload),
    });
    return res.json();
  }

  window.adminApproveCurrentOrder = async function () {
    if (!activeInvoiceOrder) {
      alert("Buat tagihan dulu, lalu setujui orderannya.");
      return;
    }
    try {
      const j = await adminCall({ action: "admin_approve", orderId: activeInvoiceOrder.orderId });
      alert(j?.ok ? "✅ Order disetujui. VIP aktif untuk pembeli." : "❌ " + (j?.error || "Gagal / tidak diizinkan"));
    } catch {
      alert("Koneksi terganggu.");
    }
  };

  window.adminGenerateVoucher = async function () {
    try {
      const j = await adminCall({ action: "admin_voucher", planId: selectedPlanId });
      const out = document.getElementById("vipAdminOutput");
      if (j?.ok) {
        if (out) out.textContent = `Kode VIP Siap Kirim: ${j.code}`;
        if (navigator.clipboard) navigator.clipboard.writeText(j.code).catch(() => {});
      } else {
        alert("❌ " + (j?.error || "Gagal / tidak diizinkan"));
      }
    } catch {
      alert("Koneksi terganggu.");
    }
  };

  /* Sinkronkan status VIP dari server (sumber kebenaran). Cache lokal hanya untuk tampilan. */
  async function refreshVipFromServer() {
    try {
      const res = await fetch("/api/vip-payment?action=verify");
      const j = await res.json();
      if (j?.ok && j.active && j.vip) {
        localStorage.setItem(STORAGE_VIP_KEY, JSON.stringify({ active: true, ...j.vip }));
      } else if (j?.ok) {
        localStorage.removeItem(STORAGE_VIP_KEY);
      }
    } catch {}
    applyVipGateState();
  }

  function watchAuthForVip() {
    try {
      if (!window.firebase || !firebase.apps?.length) return false;
      firebase.auth().onAuthStateChanged((user) => {
        if (!user) {
          localStorage.removeItem(STORAGE_VIP_KEY);
          applyVipGateState();
        } else {
          refreshVipFromServer();
        }
      });
      return true;
    } catch {
      return false;
    }
  }

  /* ========================================================================
     5. INISIALISASI TOMBOL VIP DI HEADER ATAS & PENJAGA GATE
     ======================================================================== */
  function injectTopbarVipButton() {
    const topbar = document.querySelector(".super-topbar");
    if (!topbar || document.getElementById("vipTopbarBtn")) return;

    const btn = document.createElement("button");
    btn.id = "vipTopbarBtn";
    btn.type = "button";
    btn.className = "vip-top-btn locked";
    btn.innerHTML = "👑 Buka VIP";
    btn.onclick = openVipCheckoutModal;

    const depBtn = topbar.querySelector(".deposit-top-btn");
    if (depBtn) {
      topbar.insertBefore(btn, depBtn);
    } else {
      topbar.appendChild(btn);
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    injectTopbarVipButton();
    applyVipGateState();
    if (!watchAuthForVip()) setTimeout(watchAuthForVip, 1500);
    setInterval(applyVipGateState, 1500);
  });
})();