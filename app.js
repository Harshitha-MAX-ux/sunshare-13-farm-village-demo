(() => {
  const zones = [
    { id: 'main-garden', name: 'Main building garden', short: 'MAIN_GARDEN', total: 0 },
    { id: 'main-entrance', name: 'Main building entrance', short: 'MAIN_ENTRANCE', total: 0 },
    { id: 'kutira', name: 'Near Kutira', short: 'KUTIRA', total: 0 },
    { id: 'ground', name: 'Near ground', short: 'GROUND', total: 0 },
    { id: 'bus-stand', name: 'Near bus stand', short: 'BUS_STAND', total: 0 },
    { id: 'hospital-block', name: 'Near hospital block', short: 'HOSPITAL_BLOCK', total: 0 }
  ];
  const $ = (id) => document.getElementById(id);
  const zoneSelect = $('zoneSelect');
  const channelSelect = $('channelSelect');
  const amountSelect = $('amountSelect');
  const messagePreview = $('messagePreview');
  const requestButton = $('requestButton');
  const cancelButton = $('cancelButton');
  const requestStatus = $('requestStatus');
  const pumpState = $('pumpState');
  const progressText = $('progressText');
  const progressPercent = $('progressPercent');
  const progressBar = $('progressBar');
  const deliveredReadout = $('deliveredReadout');
  const selectedZoneReadout = $('selectedZoneReadout');
  const lastReading = $('lastReading');
  const totalLitres = $('totalLitres');
  const activityList = $('activityList');
  const zoneTotals = $('zoneTotals');
  const liveMap = $('liveMap');
  let request = null;
  let runningTimer = null;
  let activity = [];
  let cumulative = 0;
  const pendingActivities = [];

  const timeLabel = (when = new Date()) => new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(when);
  const activeZone = () => zones.find((zone) => zone.id === zoneSelect.value);

  function refreshPreview() {
    const zone = activeZone();
    const command = `WATER ${zone.short} ${amountSelect.value}L`;
    messagePreview.textContent = channelSelect.value === 'Missed call'
      ? `MISSED CALL → ${zone.short} · ${amountSelect.value}L`
      : command;
    selectedZoneReadout.textContent = zone.name;
  }

  function addActivity(message, timestamp = timeLabel()) {
    activity.unshift({ time: timestamp, message });
    activity = activity.slice(0, 12);
    renderActivity();
  }

  function renderActivity() {
    if (activity.length === 0) {
      activityList.innerHTML = '<li class="empty-log">A simulated request and meter record will appear here.</li>';
      return;
    }
    activityList.innerHTML = activity.map((item) => `<li><time>${item.time}</time> · ${item.message}</li>`).join('');
  }

  function renderZoneTotals() {
    const max = Math.max(...zones.map((zone) => zone.total), 200);
    zoneTotals.innerHTML = zones.map((zone) => `
      <div class="zone-total"><b>${zone.name}</b><span class="zone-total-line"><i style="width:${Math.min(100, Math.round(zone.total / max * 100))}%"></i></span><strong>${zone.total} L</strong></div>
    `).join('');
    totalLitres.textContent = cumulative.toLocaleString();
  }

  function highlightZone(zoneId, isActive) {
    document.querySelectorAll('.live-zone').forEach((item) => {
      item.classList.toggle('active', isActive && item.dataset.zone === zoneId);
    });
  }

  function setStatus(message, type = '') {
    requestStatus.textContent = message;
    requestStatus.className = `request-status ${type}`.trim();
  }

  zoneSelect.addEventListener('change', refreshPreview);
  channelSelect.addEventListener('change', refreshPreview);
  amountSelect.addEventListener('change', refreshPreview);

  requestButton.addEventListener('click', () => {
    if (runningTimer) return;
    const zone = activeZone();
    const litres = Number(amountSelect.value);
    request = { zone, zoneId: zone.id, zoneName: zone.name, litres, channel: channelSelect.value, progress: 0 };
    progressPercent.textContent = '0%';
    progressBar.style.width = '0%';
    deliveredReadout.textContent = '0';
    refreshPreview();
    setStatus(`${request.channel} request received in the demo. Checking the selected zone and schedule…`, 'accepted');
    pumpState.innerHTML = '<i></i> REQUEST CHECK';
    cancelButton.disabled = false;
    requestButton.disabled = true;
    addActivity(`${request.channel} request for ${zone.name} · simulated GSM`);
    window.setTimeout(() => {
      if (!request || runningTimer) return;
      setStatus('Request approved. Starting the simulated delivery…', 'accepted');
      pumpState.innerHTML = '<i></i> READY';
      addActivity('Demo checks passed · source approval remains pending');
      window.setTimeout(beginWatering, 450);
    }, 650);
  });

  function beginWatering() {
    if (!request || runningTimer) return;
    request.progress = 0;
    const current = request;
    pumpState.innerHTML = '<i></i> RUNNING DEMO';
    pumpState.classList.add('running');
    liveMap.classList.add('watering');
    progressText.textContent = `Delivering to ${current.zoneName}`;
    cancelButton.disabled = false;
    requestButton.disabled = true;
    highlightZone(current.zoneId, true);
    const duration = 6500;
    const started = Date.now();
    runningTimer = window.setInterval(() => {
      if (request !== current) return;
      const elapsed = Date.now() - started;
      if (elapsed >= duration) {
        window.clearInterval(runningTimer);
        runningTimer = null;
        const completedAt = timeLabel(new Date());
        current.zone.total += current.litres;
        cumulative += current.litres;
        totalLitres.textContent = cumulative.toLocaleString();
        deliveredReadout.textContent = current.litres.toLocaleString();
        lastReading.textContent = `${current.litres} L · ${completedAt}`;
        progressText.textContent = 'Delivery complete · waiting for next turn';
        progressPercent.textContent = '100%';
        progressBar.style.width = '100%';
        pumpState.innerHTML = '<i></i> WAITING NEXT TURN';
        pumpState.classList.remove('running');
        liveMap.classList.remove('watering');
        setStatus(`${current.litres} L delivered to ${current.zoneName} at ${completedAt}. Pump stopped and is waiting for the next turn.`, 'accepted');
        highlightZone(current.zoneId, false);
        addActivity(`Meter recorded ${current.litres} L to ${current.zoneName} · pump stopped`, completedAt);
        renderZoneTotals();
        request = null;
        cancelButton.disabled = true;
        requestButton.disabled = false;
        return;
      }
      const pct = Math.min(99, Math.floor(elapsed / duration * 100));
      const delivered = Math.min(current.litres, Math.floor(current.litres * pct / 100));
      current.progress = pct;
      progressPercent.textContent = `${pct}%`;
      progressBar.style.width = `${pct}%`;
      deliveredReadout.textContent = delivered.toLocaleString();
    }, 120);
  }

  function resetCurrentRequest(message = 'Demo request cancelled.') {
    if (runningTimer) window.clearInterval(runningTimer);
    runningTimer = null;
    const zoneId = request?.zoneId;
    request = null;
    if (zoneId) highlightZone(zoneId, false);
    pumpState.innerHTML = '<i></i> STANDBY';
    pumpState.classList.remove('running');
    liveMap.classList.remove('watering');
    progressText.textContent = 'No active watering request';
    progressPercent.textContent = '0%';
    progressBar.style.width = '0%';
    deliveredReadout.textContent = '0';
    requestButton.disabled = false;
    cancelButton.disabled = true;
    setStatus(message, 'warning');
  }

  cancelButton.addEventListener('click', () => {
    if (!request) return;
    addActivity(`Request cancelled for ${request.zoneName} · simulation`);
    resetCurrentRequest();
  });

  $('clearLogButton').addEventListener('click', () => {
    activity = [];
    zones.forEach((zone) => { zone.total = 0; });
    cumulative = 0;
    renderActivity();
    renderZoneTotals();
    lastReading.textContent = '—';
    addActivity('Demo usage record cleared');
  });

  refreshPreview();
  renderZoneTotals();
})();
