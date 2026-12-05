// api/_wetrackr.js
// (o "_" no nome impede a Vercel de expor este arquivo como rota)
//
// A Velani só manda webhook de cobrança criada pela API quando o Pix é PAGO
// (transaction.paid). Pra WeTrackr mostrar a venda como PENDENTE assim que o
// Pix é gerado, avisamos a WeTrackr daqui, no mesmo formato do webhook da Velani
// (transaction.created). Quando o cliente paga, o transaction.paid da própria
// Velani chega com o mesmo id e a WeTrackr atualiza a venda.
//
// Configuração (Vercel > Settings > Environment Variables):
//   WETRACKR_WEBHOOK_URL = URL do webhook "Velanipag" na WeTrackr
//                          (Integrações > Webhooks & API). Sem ela, nada é enviado.
//   WETRACKR_WEBHOOK_SECRET = (opcional) o mesmo whsec_ colado nesse webhook da
//                          WeTrackr. Se ele estiver lá, a WeTrackr só aceita
//                          avisos assinados, então esta variável passa a ser obrigatória.

const crypto = require("crypto");

const TIMEOUT_MS = 3000;

async function notifyPendingSale({ transaction, payload }) {
  const url = process.env.WETRACKR_WEBHOOK_URL;
  if (!url || !transaction || !transaction.id) return;

  const tracking = payload.tracking || {};
  const event = {
    event: "transaction.created",
    data: {
      id: transaction.id,
      externalId: payload.externalId,
      amount: transaction.amount || payload.amount,
      status: transaction.status || "pending",
      paymentMethod: "pix",
      customerName: payload.customer && payload.customer.name,
      customerEmail: (payload.customer && payload.customer.email) || null,
      createdAt: transaction.createdAt || new Date().toISOString(),
      paidAt: null,
      tracking: {
        utm_source: tracking.utm_source || null,
        utm_campaign: tracking.utm_campaign || null,
        utm_medium: tracking.utm_medium || null,
        utm_content: tracking.utm_content || null,
        utm_term: tracking.utm_term || null,
        src: tracking.src || null,
        sck: tracking.sck || null,
      },
    },
  };

  // Nunca derruba a cobrança: se a WeTrackr falhar ou demorar, só registra no log.
  const body = JSON.stringify(event);
  const headers = { "Content-Type": "application/json", "X-Webhook-Event-Id": `created-${transaction.id}` };
  // Se o webhook na WeTrackr tiver o segredo whsec_ da Velani, assina igual à Velani:
  // X-Webhook-Signature = "sha256=" + HMAC-SHA256(corpo, segredo) em hex.
  const secret = process.env.WETRACKR_WEBHOOK_SECRET;
  if (secret) {
    headers["X-Webhook-Signature"] = "sha256=" + crypto.createHmac("sha256", secret).update(body).digest("hex");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(url, { method: "POST", headers, body, signal: controller.signal });
    if (!r.ok) console.error("WeTrackr recusou venda pendente:", r.status, (await r.text()).slice(0, 200));
  } catch (err) {
    console.error("Falha ao avisar WeTrackr da venda pendente:", err && err.message);
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { notifyPendingSale };
