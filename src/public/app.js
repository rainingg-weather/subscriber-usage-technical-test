const elements = {
  apiStatus: document.getElementById("api-status"),
  apiStatusText: document.getElementById("api-status-text"),
  refreshBtn: document.getElementById("refresh-btn"),
  kpiSubscribers: document.getElementById("kpi-subscribers"),
  kpiRecords: document.getElementById("kpi-records"),
  kpiCalls: document.getElementById("kpi-calls"),
  kpiSms: document.getElementById("kpi-sms"),
  kpiData: document.getElementById("kpi-data"),
  usageForm: document.getElementById("usage-form"),
  submitBtn: document.getElementById("submit-btn"),
  formFeedback: document.getElementById("form-feedback"),
  summaryBody: document.getElementById("summary-body"),
  recordsBody: document.getElementById("records-body"),
  filterForm: document.getElementById("filter-form"),
  filterSubscriber: document.getElementById("filter-subscriber"),
  filterOrder: document.getElementById("filter-order")
};

const numberFmt = new Intl.NumberFormat("en-US");
const wibDateFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false
});

function createCell(text, className = "") {
  const td = document.createElement("td");
  if (className) {
    td.className = className;
  }
  td.textContent = text;
  return td;
}

function renderEmptyRow(tbody, message) {
  tbody.replaceChildren();
  const tr = document.createElement("tr");
  const td = document.createElement("td");
  td.colSpan = 6;
  td.className = "empty-cell";
  td.textContent = message;
  tr.appendChild(td);
  tbody.appendChild(tr);
}

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const details = payload?.error?.details
      ? payload.error.details.map((d) => d.message).join(" ")
      : "";
    throw new Error(details || payload?.error?.message || `HTTP ${response.status}`);
  }
  return payload;
}

async function checkHealth() {
  try {
    const health = await fetchJson("/api/health");
    elements.apiStatus.className = "status-pill ok";
    elements.apiStatusText.textContent = `ONLINE · ${health.recordCount} records`;
  } catch (err) {
    elements.apiStatus.className = "status-pill error";
    elements.apiStatusText.textContent = `OFFLINE · ${err.message}`;
  }
}

function renderSummary(summaryPayload) {
  const { data: rows, meta } = summaryPayload;

  elements.kpiSubscribers.textContent = numberFmt.format(meta.subscriberCount);
  elements.kpiRecords.textContent = numberFmt.format(meta.recordCount);
  elements.kpiCalls.textContent = `${numberFmt.format(meta.totalCallMinutes)} min`;
  elements.kpiSms.textContent = numberFmt.format(meta.totalSmsCount);
  elements.kpiData.textContent = `${numberFmt.format(meta.totalDataUsageMB)} MB`;

  if (rows.length === 0) {
    renderEmptyRow(elements.summaryBody, "No subscriber usage summaries yet.");
    return;
  }

  const maxData = Math.max(...rows.map((r) => r.totalDataUsageMB), 1);
  const fragment = document.createDocumentFragment();

  for (const row of rows) {
    const tr = document.createElement("tr");

    const subCell = document.createElement("td");
    const badge = document.createElement("span");
    badge.className = "sub-badge";
    badge.textContent = row.subscriberId;
    subCell.appendChild(badge);
    tr.appendChild(subCell);

    tr.appendChild(createCell(numberFmt.format(row.recordCount), "num"));
    tr.appendChild(createCell(numberFmt.format(row.totalCallMinutes), "num"));
    tr.appendChild(createCell(numberFmt.format(row.totalSmsCount), "num"));
    tr.appendChild(createCell(numberFmt.format(row.totalDataUsageMB), "num"));

    const barCell = document.createElement("td");
    const track = document.createElement("div");
    track.className = "bar-track";
    const fill = document.createElement("div");
    fill.className = "bar-fill";
    fill.style.width = `${Math.max(4, Math.round((row.totalDataUsageMB / maxData) * 100))}%`;
    track.appendChild(fill);
    barCell.appendChild(track);
    tr.appendChild(barCell);

    fragment.appendChild(tr);
  }

  elements.summaryBody.replaceChildren(fragment);
}

function renderRecords(recordsPayload) {
  const rows = recordsPayload.data;
  if (rows.length === 0) {
    renderEmptyRow(elements.recordsBody, "No matching usage records found.");
    return;
  }

  const fragment = document.createDocumentFragment();

  for (const record of rows) {
    const tr = document.createElement("tr");

    const subCell = document.createElement("td");
    const badge = document.createElement("span");
    badge.className = "sub-badge";
    badge.textContent = record.subscriberId;
    subCell.appendChild(badge);
    tr.appendChild(subCell);

    tr.appendChild(createCell(numberFmt.format(record.callMinutes), "num"));
    tr.appendChild(createCell(numberFmt.format(record.smsCount), "num"));
    tr.appendChild(createCell(numberFmt.format(record.dataUsageMB), "num"));

    const dateLabel = `${wibDateFmt.format(new Date(record.recordedAt))} WIB`;
    tr.appendChild(createCell(dateLabel, "mono"));

    const shortId = record.id.slice(0, 8);
    const idCell = createCell(shortId, "id-cell");
    idCell.title = record.id;
    tr.appendChild(idCell);

    fragment.appendChild(tr);
  }

  elements.recordsBody.replaceChildren(fragment);
}

async function loadAllData() {
  const params = new URLSearchParams();
  const subscriberFilter = elements.filterSubscriber.value.trim();
  if (subscriberFilter) {
    params.set("subscriberId", subscriberFilter);
  }
  params.set("order", elements.filterOrder.value);

  await Promise.all([
    checkHealth(),
    fetchJson("/api/usage/summary").then(renderSummary),
    fetchJson(`/api/usage?${params.toString()}`).then(renderRecords)
  ]).catch((err) => {
    elements.formFeedback.className = "feedback err";
    elements.formFeedback.textContent = `Failed to load dashboard data: ${err.message}`;
  });
}

function parseOptionalNumber(rawValue) {
  const trimmed = String(rawValue ?? "").trim();
  if (trimmed === "") {
    return null;
  }
  return Number(trimmed);
}

elements.usageForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  elements.formFeedback.textContent = "";
  elements.formFeedback.className = "feedback";
  elements.submitBtn.disabled = true;

  const formData = new FormData(elements.usageForm);
  const payload = {
    subscriberId: String(formData.get("subscriberId") || "").trim(),
    callMinutes: parseOptionalNumber(formData.get("callMinutes")),
    smsCount: parseOptionalNumber(formData.get("smsCount")),
    dataUsageMB: parseOptionalNumber(formData.get("dataUsageMB"))
  };

  try {
    const created = await fetchJson("/api/usage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    elements.formFeedback.className = "feedback ok";
    elements.formFeedback.textContent = `Recorded usage for ${created.data.subscriberId} (${created.data.dataUsageMB} MB).`;
    elements.usageForm.reset();
    await loadAllData();
  } catch (err) {
    elements.formFeedback.className = "feedback err";
    elements.formFeedback.textContent = err.message;
  } finally {
    elements.submitBtn.disabled = false;
  }
});

elements.filterForm.addEventListener("submit", (event) => {
  event.preventDefault();
  loadAllData();
});

elements.refreshBtn.addEventListener("click", () => {
  loadAllData();
});

for (const chip of document.querySelectorAll(".btn-chip")) {
  chip.addEventListener("click", () => {
    document.getElementById("subscriberId").value = chip.dataset.sub || "";
    document.getElementById("callMinutes").value = chip.dataset.call || "";
    document.getElementById("smsCount").value = chip.dataset.sms || "";
    document.getElementById("dataUsageMB").value = chip.dataset.data || "";
  });
}

loadAllData();
