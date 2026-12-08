# SunShare Campus Demo

A self-contained browser simulation of a proposed solar-powered campus irrigation service. It demonstrates six illustrative watering zones: the main building garden, main building entrance, near Kutira, near the ground, near the bus stand, and near the hospital block.

## Two pages

- `index.html` is the project overview and campus pipe map.
- Choose **Explore the demo** to open `demo.html`, the separate interactive watering demo.
- The demo includes six zones: main building garden, main building entrance, near Kutira, near ground, near bus stand, and near hospital block.

## Run it in VS Code

1. Unzip `SunShare-MIT-Campus-Demo-Updated.zip`.
2. In VS Code, choose **File → Open Folder…** and select the extracted folder.
3. Run the site using either option:
   - Use the **Live Server** extension and choose **Open with Live Server**, or
   - In the VS Code terminal, run:

   ```powershell
   py -m http.server 8001
   ```

4. In a browser, go to `http://localhost:8001`.

If `py` is unavailable, try `python -m http.server 8001`.

## Try the simulation

- Open `demo.html` from the overview page.
- Select one of the six garden zones, choose SMS or missed-call, and choose an illustrative volume.
- Click **Simulate watering turn** once. The request check, delivery animation and meter record run automatically.
- Watch water flow across the diagram to the selected zone, the simulated meter count progress, and the usage record update.
- When the chosen volume has been delivered, the pump animation stops, the page shows the amount, destination and time, and the system waits for the next turn.

The GSM/SMS flow is simulated in the browser. It does not send a real message or control a pump.

## What a real campus pilot would need

- Campus facilities approval and a site survey.
- A confirmed, quality-checked water source suitable for each intended use.
- Plumbing design for main and branch lines, shut-off valves, meters, and safe drainage.
- A low-flow design for small spaces and indoor planters; confirm drainage and avoid wet floors or walkways.
- Qualified electrical and plumbing professionals for solar, pump, control, and installation work.
- If GSM is selected: local mobile coverage, SIM/service, authorized staff numbers, controller logic, and a safe pump-control interface.

This is a concept/demo only. All water volumes and zone layouts are illustrative, not engineering specifications. No physical solar panels, pump, tank, GSM hardware, valves, or meters are connected.
