(function () {
  "use strict";

  const FARMS = [
    "Ramesh", "Sunita", "Ravi", "Lakshmi", "Manju", "Basavaraj", "Asha",
    "Mohan", "Geetha", "Kumar", "Savita", "Prakash", "Meena"
  ].map((owner, index) => ({ id: index + 1, owner, code: `F${String(index + 1).padStart(2, "0")}` }));
  const DAILY_LIMIT = 15600;
  const TANK_CAPACITY = 12000;
  const FLOW_L_PER_HOUR = 600;
  const PUMP_KW = 0.8;
  const BATTERY_CAPACITY_KWH = 8;
  const BATTERY_RESERVE_KWH = 1.2;
  const INITIAL_BATTERY_KWH = 4.8;
  const INITIAL_TANK_LITRES = 8400;
  const INITIAL_SOURCE_LITRES = 24000;
  const FARM_ALLOCATION = 3600;
  const SIM_SECONDS_PER_SYSTEM_HOUR = 5;
  const SOLAR_OUTPUT_KW = { sun: 1.6, cloud: 0.35, night: 0 };
  const $ = id => document.getElementById(id);
  const fmt = n => Math.max(0, Math.round(n)).toLocaleString("en-IN");
  const litres = n => `${fmt(n)} L`;
  let state;
  let selectedFarmId = 1;
  let lastFrame = performance.now();
  let renderTimer = 0;

  function farmById(id) { return FARMS.find(farm => farm.id === Number(id)); }
  function timeNow() { return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); }
  function log(message) { state.log.unshift({ time: timeNow(), message }); state.log = state.log.slice(0, 40); }
  function reply(farmId, message, kind = "reply") {
    state.messages[farmId].push({ message, kind, time: timeNow() });
    state.messages[farmId] = state.messages[farmId].slice(-16);
  }

  function createFarmMap() {
    const topXs = [54, 166, 278, 390, 502, 614, 726];
    const bottomXs = [110, 222, 334, 446, 558, 670];
    const branches = [];
    const nodes = [];
    FARMS.forEach((farm, index) => {
      const top = index < 7;
      const x = top ? topXs[index] : bottomXs[index - 7];
      const nodeY = top ? 160 : 350;
      const nodeX = x - 42;
      const valveX = x + 27;
      const valveY = top ? nodeY + 27 : nodeY + 27;
      const pathD = `M${valveX} 252V${valveY}`;
      branches.push(`<path id="branch-${farm.id}" class="map-branch" d="${pathD}"/>`);
      const ownerLabel = farm.owner.length > 10 ? `${farm.owner.slice(0, 9)}…` : farm.owner;
      nodes.push(`<g id="node-${farm.id}" class="farm-node${farm.id === selectedFarmId ? " selected" : ""}" transform="translate(${nodeX} ${nodeY})" data-farm="${farm.id}" tabindex="0" role="button" aria-label="Select ${farm.owner}, ${farm.code}">
        <text class="map-owner" x="42" y="10" text-anchor="middle">${ownerLabel}</text>
        <rect class="farm-plot" x="0" y="16" width="84" height="49" rx="8"/>
        <path class="crop-row" d="M10 52h64M15 43h54M21 34h42"/>
        <path class="crop-stems" d="M19 54v-8m0 3-4-4m4 7 4-4m13 6v-9m0 4-4-4m4 7 4-4m14 6v-8m0 4-4-4m4 7 4-4"/>
        <text class="farm-code" x="42" y="79" text-anchor="middle">${farm.code} · ${ownerLabel}</text>
        <circle id="valve-${farm.id}" class="farm-valve" cx="69" cy="27" r="5"/>
      </g>`);
    });
    $("farmBranches").innerHTML = branches.join("");
    $("farmNodes").innerHTML = nodes.join("");
    document.querySelectorAll(".farm-node").forEach(node => {
      node.addEventListener("click", () => selectFarm(Number(node.dataset.farm)));
      node.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault(); selectFarm(Number(node.dataset.farm));
        }
      });
    });
  }

  function populateFarmList() {
    $("farmerList").replaceChildren();
    FARMS.forEach(farm => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `farm-choice${farm.id === selectedFarmId ? " active" : ""}`;
      button.dataset.farm = String(farm.id);
      button.disabled = Boolean(state.pump);
      button.innerHTML = `<span class="farm-choice-code">${farm.code}</span><span class="farm-choice-owner">${farm.owner}</span><span class="farm-choice-dot"></span>`;
      button.addEventListener("click", () => selectFarm(farm.id));
      $("farmerList").appendChild(button);
    });
  }

  function populateTransferTargets() {
    const select = $("transferTarget");
    select.replaceChildren();
    FARMS.filter(farm => farm.id !== selectedFarmId).forEach(farm => {
      const option = document.createElement("option");
      option.value = String(farm.id);
      option.textContent = `${farm.code} · ${farm.owner}`;
      select.appendChild(option);
    });
  }

  function selectFarm(id) {
    if (state.pump) return;
    selectedFarmId = id;
    populateFarmList();
    populateTransferTargets();
    createFarmMap();
    render();
  }

  function init() {
    const balance = {}, delivered = {}, messages = {}, pendingDry = {};
    FARMS.forEach(farm => {
      balance[farm.id] = FARM_ALLOCATION;
      delivered[farm.id] = 0;
      messages[farm.id] = [];
      pendingDry[farm.id] = false;
    });
    state = {
      balance, delivered, messages, pendingDry,
      usedToday: 0, tank: INITIAL_TANK_LITRES, source: INITIAL_SOURCE_LITRES,
      pvMode: "sun", pvKw: SOLAR_OUTPUT_KW.sun,
      batteryKwh: INITIAL_BATTERY_KWH, solarGeneratedKwh: 0,
      pumpEnergyKwh: 0, surplusKwh: 0, villageEnergyKwh: 0,
      pump: null, log: []
    };
    selectedFarmId = 1;
    $("tod").value = "sun";
    log("Village network online · 13 registered farms · shared tank and solar battery ready");
    populateFarmList();
    populateTransferTargets();
    createFarmMap();
    render();
  }

  function canRun(hours, mode, farmId) {
    const neededKwh = PUMP_KW * hours;
    const availableKwh = Math.max(0, state.batteryKwh - BATTERY_RESERVE_KWH) + state.pvKw * hours;
    if (availableKwh + 0.0001 < neededKwh) {
      reply(farmId, "The battery reserve is too low for that turn. Wait for the village solar array to charge, or request less water.");
      log(`${farmById(farmId).code}: request refused · protected battery reserve`);
      render(); return false;
    }
    if (mode === "farm") {
      const amount = FLOW_L_PER_HOUR * hours;
      if (amount > state.balance[farmId]) {
        reply(farmId, `Available allocation: ${litres(state.balance[farmId])}. This request needs ${litres(amount)}.`);
        log(`${farmById(farmId).code}: request refused · farm water allocation too low`);
        render(); return false;
      }
      if (amount > state.tank) {
        reply(farmId, `The shared tank currently holds ${litres(state.tank)}. Refill the village tank before this turn.`);
        log(`${farmById(farmId).code}: request refused · insufficient shared tank water`);
        render(); return false;
      }
      if (state.usedToday + amount > DAILY_LIMIT) {
        reply(farmId, "The village daily delivery plan is reached. The group can review the next allocation period.");
        log(`${farmById(farmId).code}: request refused · village daily delivery plan reached`);
        render(); return false;
      }
    } else if (mode === "refill") {
      const amount = FLOW_L_PER_HOUR * hours;
      if (amount > TANK_CAPACITY - state.tank) {
        log("Tank refill refused · shared tank has no room"); render(); return false;
      }
      if (amount > state.source) {
        log("Tank refill refused · approved village water source is low"); render(); return false;
      }
    }
    return true;
  }

  function requestFarmTurn(farmId, hours) {
    const farm = farmById(farmId);
    if (state.pump) {
      reply(farmId, `${state.pump.mode === "refill" ? "The shared tank is refilling" : `${farmById(state.pump.farmId).code} already has the pump turn`}. Please try again after the pump is free.`);
      log(`${farm.code}: call received · shared pump busy`); render(); return;
    }
    if (!canRun(hours, "farm", farmId)) return;
    const amount = FLOW_L_PER_HOUR * hours;
    state.pump = { mode: "farm", farmId, totalHours: hours, hoursLeft: hours, delivered: 0 };
    reply(farmId, `Caller ID verified for ${farm.owner}, ${farm.code}. Valve opened. Up to ${litres(amount)} will be measured at your farm.`);
    log(`${farm.code} · ${farm.owner}: registered call verified · dedicated valve opened · ${litres(amount)} requested`);
    render();
  }

  function requestRefill() {
    if (state.pump) { log("Tank refill unavailable · village pump is busy"); render(); return; }
    if (!canRun(1, "refill", selectedFarmId)) return;
    state.pump = { mode: "refill", farmId: null, totalHours: 1, hoursLeft: 1, delivered: 0 };
    log("Shared tank refill started · approved source · solar and battery checked"); render();
  }

  function finishPump(reason = "") {
    if (!state.pump) return;
    const active = state.pump;
    const amount = Math.round(active.delivered);
    if (active.mode === "farm") {
      const farm = farmById(active.farmId);
      reply(active.farmId, reason || `Turn complete. Your private outlet meter recorded ${litres(amount)}. Remaining allocation: ${litres(state.balance[active.farmId])}.`);
      log(`${farm.code} · ${farm.owner}: ${reason ? "turn stopped safely" : "turn complete"} · ${litres(amount)} metered`);
    } else {
      log(`Shared tank refill ${reason ? "stopped safely" : "complete"} · ${litres(amount)} added`);
    }
    state.pump = null; render();
  }

  function updateEnergyAndWater(deltaSeconds) {
    const simHours = deltaSeconds / SIM_SECONDS_PER_SYSTEM_HOUR;
    const solarKwh = state.pvKw * simHours;
    state.solarGeneratedKwh += solarKwh;
    let poweredHours = simHours;
    let loadKwh = 0;
    if (state.pump) {
      loadKwh = PUMP_KW * simHours;
      const energyAfter = state.batteryKwh + solarKwh - loadKwh;
      if (energyAfter < BATTERY_RESERVE_KWH) {
        const usable = Math.max(0, state.batteryKwh + solarKwh - BATTERY_RESERVE_KWH);
        const fraction = loadKwh > 0 ? Math.min(1, usable / loadKwh) : 1;
        poweredHours *= fraction;
        loadKwh *= fraction;
        state.batteryKwh = BATTERY_RESERVE_KWH;
      } else state.batteryKwh = energyAfter;
      state.pumpEnergyKwh += loadKwh;
    } else state.batteryKwh += solarKwh;

    if (state.batteryKwh > BATTERY_CAPACITY_KWH) {
      state.surplusKwh += state.batteryKwh - BATTERY_CAPACITY_KWH;
      state.batteryKwh = BATTERY_CAPACITY_KWH;
    }
    state.batteryKwh = Math.max(0, Math.min(BATTERY_CAPACITY_KWH, state.batteryKwh));

    if (state.pump) {
      const active = state.pump;
      const usedHours = Math.min(active.hoursLeft, poweredHours);
      const volume = Math.min(active.hoursLeft * FLOW_L_PER_HOUR, usedHours * FLOW_L_PER_HOUR);
      active.hoursLeft = Math.max(0, active.hoursLeft - usedHours);
      active.delivered += volume;
      if (active.mode === "farm") {
        state.tank = Math.max(0, state.tank - volume);
        state.balance[active.farmId] = Math.max(0, state.balance[active.farmId] - volume);
        state.delivered[active.farmId] += volume;
        state.usedToday += volume;
      } else {
        state.source = Math.max(0, state.source - volume);
        state.tank = Math.min(TANK_CAPACITY, state.tank + volume);
      }
      if (active.hoursLeft <= 0.004) finishPump();
      else if (poweredHours + 0.0001 < simHours && state.batteryKwh <= BATTERY_RESERVE_KWH + 0.0001) {
        finishPump("Battery reserve reached. The system closed the valve safely; only metered water delivered is counted.");
      }
    }
  }

  function renderPhone() {
    const farm = farmById(selectedFarmId);
    $("phoneFarmer").textContent = `${farm.owner} · ${farm.code} · registered`;
    const screen = $("scr"); screen.replaceChildren();
    if (!state.messages[selectedFarmId].length) {
      const welcome = document.createElement("div"); welcome.className = "msg system";
      welcome.textContent = `Registered number for ${farm.owner}, ${farm.code}. One missed call requests the default water turn.`;
      screen.appendChild(welcome);
    }
    state.messages[selectedFarmId].forEach(item => {
      const bubble = document.createElement("div");
      bubble.className = `msg${item.kind === "outgoing" ? " me" : item.kind === "system" ? " system" : ""}`;
      bubble.textContent = item.message; screen.appendChild(bubble);
    });
    screen.scrollTop = screen.scrollHeight;
  }

  function renderBalances() {
    const list = $("balanceList"); list.replaceChildren();
    FARMS.forEach(farm => {
      const row = document.createElement("div");
      row.className = `balance-row${farm.id === selectedFarmId ? " selected" : ""}${state.pump && state.pump.mode === "farm" && farm.id === state.pump.farmId ? " watering" : ""}`;
      row.innerHTML = `<span class="balance-code">${farm.code}</span><span class="balance-name">${farm.owner}</span><span class="balance-value">${litres(state.balance[farm.id])}</span><span class="balance-mini"><i style="width:${Math.max(0, Math.min(100, state.balance[farm.id] / FARM_ALLOCATION * 100))}%"></i></span>`;
      row.addEventListener("click", () => selectFarm(farm.id));
      list.appendChild(row);
    });
  }

  function renderLog() {
    const list = $("log"); list.replaceChildren();
    if (!state.log.length) {
      const empty = document.createElement("li"); empty.className = "empty-log"; empty.textContent = "Village activity will appear here."; list.appendChild(empty); return;
    }
    state.log.forEach(item => {
      const line = document.createElement("li");
      const time = document.createElement("time"); time.textContent = item.time;
      time.style.cssText = "color:#a0a89e;margin-right:5px;font-size:7px";
      line.append(time, document.createTextNode(item.message)); list.appendChild(line);
    });
  }

  function render() {
    const currentFarm = farmById(selectedFarmId);
    const batteryPct = state.batteryKwh / BATTERY_CAPACITY_KWH * 100;
    const tankPct = state.tank / TANK_CAPACITY * 100;
    $("us").innerHTML = `${fmt(state.usedToday)} <small>L</small>`;
    $("capacityText").textContent = `${(state.usedToday / DAILY_LIMIT * 100).toFixed(0)}%`;
    $("ub").style.width = `${Math.min(100, state.usedToday / DAILY_LIMIT * 100)}%`;
    $("batteryLevel").textContent = `${batteryPct.toFixed(0)}%`;
    $("batteryBar").style.width = `${batteryPct}%`;
    $("batteryStatus").textContent = `${state.batteryKwh.toFixed(1)} / ${BATTERY_CAPACITY_KWH} kWh · reserve ${BATTERY_RESERVE_KWH} kWh`;
    $("batterySvgText").textContent = `${batteryPct.toFixed(0)}%`;
    $("tankLevel").textContent = litres(state.tank);
    $("tankBar").style.width = `${tankPct}%`;
    $("tankStatus").textContent = state.tank < 1200 ? "Low · refill before the next turn" : `of ${fmt(TANK_CAPACITY)} L capacity`;
    $("sourceLevel").textContent = litres(state.source);
    const tankHeight = 30 * tankPct / 100;
    $("tankFill").setAttribute("y", String(118 - tankHeight));
    $("tankFill").setAttribute("height", String(tankHeight));
    $("solarOutput").innerHTML = `${state.pvKw.toFixed(1)} <small>kW now</small>`;
    $("modeText").textContent = state.pvMode === "night" ? "Battery backup" : state.pump ? "Solar + battery" : "Charging / ready";
    $("meterRead").textContent = `${fmt(state.usedToday)} L delivered today`;
    $("sceneSun").setAttribute("fill", state.pvMode === "night" ? "#e2e8dc" : state.pvMode === "cloud" ? "#ead9a0" : "#f3c75f");
    $("systemStatus").className = `system-status${state.pump ? " busy" : state.tank < 1200 ? " offline" : ""}`;
    $("systemStatus").innerHTML = `<i></i> ${state.pump ? state.pump.mode === "refill" ? "TANK REFILL" : `${farmById(state.pump.farmId).code} VALVE OPEN` : state.tank < 1200 ? "LOW TANK" : "13 FARMS READY"}`;
    $("pumpIndicator").setAttribute("fill", state.pump ? "#8fe282" : "#91a497");
    $("pumpRotor").classList.toggle("spinning", Boolean(state.pump));
    $("st").textContent = state.pump
      ? state.pump.mode === "refill" ? `Refilling village tank · ${litres(state.pump.delivered)} added · ${state.pump.hoursLeft.toFixed(1)} h remaining` : `${farmById(state.pump.farmId).code} · ${farmById(state.pump.farmId).owner} selected · ${litres(state.pump.delivered)} metered · ${state.pump.hoursLeft.toFixed(1)} h remaining`
      : state.tank < 1200 ? "Shared tank is low · refill before the next farm turn" : "Ready · waiting for one of 13 registered farmers to call";
    $("sourcePipe").classList.toggle("flowing", Boolean(state.pump && state.pump.mode === "farm"));
    $("pumpToTank").classList.toggle("flowing", Boolean(state.pump && state.pump.mode === "refill"));
    $("mainLine").classList.toggle("flowing", Boolean(state.pump && state.pump.mode === "farm"));
    document.querySelectorAll(".map-branch").forEach(branch => branch.classList.toggle("flowing", Boolean(state.pump && state.pump.mode === "farm" && Number(branch.id.split("-")[1]) === state.pump.farmId)));
    document.querySelectorAll(".farm-node").forEach(node => {
      const id = Number(node.dataset.farm);
      node.classList.toggle("selected", id === selectedFarmId);
      node.classList.toggle("watering", Boolean(state.pump && state.pump.mode === "farm" && id === state.pump.farmId));
      const valve = $(`valve-${id}`);
      if (valve) valve.classList.toggle("open", Boolean(state.pump && state.pump.mode === "farm" && id === state.pump.farmId));
    });
    $("surplusValue").textContent = `${state.surplusKwh.toFixed(1)} kWh available`;
    $("villageEnergy").textContent = `${state.villageEnergyKwh.toFixed(1)} kWh`;
    $("sharePower").disabled = state.surplusKwh < .5;
    $("transferWater").disabled = state.balance[selectedFarmId] < 600;
    $("refillTank").disabled = Boolean(state.pump) || TANK_CAPACITY - state.tank < FLOW_L_PER_HOUR || state.source < FLOW_L_PER_HOUR || state.batteryKwh - BATTERY_RESERVE_KWH + state.pvKw < PUMP_KW;
    $("call").disabled = Boolean(state.pump);
    populateFarmList();
    renderPhone(); renderBalances(); renderLog();
  }

  function sendSms(event) {
    event.preventDefault();
    const input = $("txt"); const text = input.value.trim(); if (!text) return;
    input.value = ""; reply(selectedFarmId, text, "outgoing");
    const command = text.toUpperCase().match(/^ON\s*([1-3])$/);
    if (command) requestFarmTurn(selectedFarmId, Number(command[1]));
    else if (text.toUpperCase() === "YES" && state.pendingDry[selectedFarmId]) {
      state.pendingDry[selectedFarmId] = false;
      reply(selectedFarmId, "Dry-field alert confirmed. Checking this farm’s allocation, tank water and village battery.", "system");
      requestFarmTurn(selectedFarmId, 2);
    } else {
      reply(selectedFarmId, "Try ON 1, ON 2 or ON 3. SMS is simulated in this demo.");
      log(`${farmById(selectedFarmId).code}: unrecognized SMS command`); render();
    }
  }

  $("call").addEventListener("click", () => {
    if (state.pump) return;
    const farm = farmById(selectedFarmId);
    reply(selectedFarmId, `GSM demo: caller ID matched ${farm.owner}, ${farm.code}. Your default 600 L turn is being checked.` , "system");
    log(`Missed call · registered caller ${farm.owner} matched to ${farm.code}`);
    requestFarmTurn(selectedFarmId, 1);
  });
  $("smsForm").addEventListener("submit", sendSms);
  $("dry").addEventListener("click", () => {
    state.pendingDry[selectedFarmId] = true;
    reply(selectedFarmId, `Soil sensor demo: ${farmById(selectedFarmId).code} is dry. Reply YES to request a 2-hour turn.`, "system");
    log(`Soil sensor demo · ${farmById(selectedFarmId).code} dry-field alert`); render();
  });
  $("tod").addEventListener("change", event => {
    state.pvMode = event.target.value; state.pvKw = SOLAR_OUTPUT_KW[state.pvMode];
    log(`${event.target.selectedOptions[0].textContent} selected · PV output ${state.pvKw.toFixed(1)} kW`); render();
  });
  $("refillTank").addEventListener("click", requestRefill);
  $("transferWater").addEventListener("click", () => {
    const from = selectedFarmId; const to = Number($("transferTarget").value);
    if (!to || state.balance[from] < 600) return;
    state.balance[from] -= 600; state.balance[to] += 600;
    reply(from, `600 L water entitlement transferred to ${farmById(to).code}, ${farmById(to).owner}. This is an allocation change, not physical water movement.`);
    reply(to, `600 L entitlement received from ${farmById(from).code}, ${farmById(from).owner}.`);
    log(`Water entitlement transfer · ${farmById(from).code} → ${farmById(to).code} · 600 L · no water moved`); render();
  });
  $("sharePower").addEventListener("click", () => {
    if (state.surplusKwh < .5) return;
    state.surplusKwh -= .5; state.villageEnergyKwh += .5;
    log("Surplus solar allocated · 0.5 kWh shared with simulated village loads"); render();
  });
  $("rst").addEventListener("click", init);
  $("clearLog").addEventListener("click", () => { state.log = []; renderLog(); });

  function frame(now) {
    const dt = Math.min((now - lastFrame) / 1000, .25); lastFrame = now;
    updateEnergyAndWater(dt);
    renderTimer += dt;
    if (state.pump && renderTimer >= .12) { renderTimer = 0; render(); }
    requestAnimationFrame(frame);
  }

  init();
  requestAnimationFrame(frame);
})();
