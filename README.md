# SunShare — interactive 13-farm village concept

This responsive two-page concept website introduces SunShare and simulates one community-owned solar array, battery, pump and shared tank connected to 13 farms. Each farm has a registered caller ID, dedicated valve, and water meter in the model.

## Run in VS Code

1. Extract the ZIP.
2. Open the extracted `sunshare` folder in VS Code.
3. Install the **Live Server** extension if needed.
4. Right-click `index.html` and choose **Open with Live Server**.
5. Click **Explore the demo** or **Try the live simulation** to open the separate 13-farm demo page.

No Node.js, npm install, API key, or build step is required. The site can also be opened directly by double-clicking `index.html`; its demo link opens `demo.html` in the same folder. Google Fonts are optional; local system fonts are used if the network is unavailable.

## Try the 13-farm demo

- Select one of the 13 registered farm owners in the list or click that farm on the village map.
- Click **Give missed call**. The simulation matches the selected registered caller to one farm, checks battery, water allocation, tank level, and daily village limits, then opens only that farm’s valve for the default 600 L turn.
- The animated pump and selected pipe branch show the route. The farmer’s meter, allocation, tank, community total, battery, and activity log update while water flows.
- Send `ON 2` by the simulated SMS form to request a two-hour turn (1,200 L). The battery can support a night request only while energy above the protected reserve is available.
- Use **Refill tank** to run a simulated 600 L refill from the approved source. The source reserve and shared tank levels change together.
- Share 0.5 kWh of solar surplus with simulated village loads when the battery is full.
- Transfer 600 L of water entitlement from the selected farm to another farm. This changes allocation only; it does not move water already in the tank.

One simulated system hour takes five seconds. Farm names, energy ratings, capacities and flows are demonstration values.

## Real-world boundary

This is a browser simulation. It does not receive GSM calls, authenticate real phone numbers, send SMS, measure electricity or water, control valves, or connect to the grid. A real village installation would require one community-sized solar array, battery and battery-management system, charge controller, GSM modem and controller, protected pump switching, a shared tank, a safe distribution manifold, 13 dedicated valves and calibrated meters, tank-level and dry-run protection, an approved water source, and farmer agreements.

A real controller must verify an allow-listed caller, turn schedule, water allocation, tank level, battery reserve, and hardware safety interlocks before opening a valve. Unknown, hidden or blocked caller IDs must be rejected. Electricity export requires a suitable grid connection and local approval. Water entitlement transfers and use must follow consent, community rules, and applicable water permissions. All equipment ratings and quantities shown here are illustrative, not engineering recommendations.
