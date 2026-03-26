# OB Bar Inventory MVP

This is a zero-dependency MVP for your Excel-first inventory workflow.

## What it does

- upload an `.xlsx` workbook from the browser
- parse the comparison-style sheets from your current Excel format
- skip derived sheets like totals and calculation tabs
- preview parsed inventory rows
- confirm the import and save records locally as JSON
- show the latest confirmed stock snapshot

## Run

```powershell
npm start
```

Then open [http://localhost:3000](http://localhost:3000).

## Free Public Link

To use the app from a different Wi-Fi network for free, run:

```powershell
npm run share
```

This starts the local app if needed, then opens a free Cloudflare Quick Tunnel and prints a public `https://...trycloudflare.com` link that you can open from any Wi-Fi.

Important notes:

- keep the terminal window open while people are using the app
- your computer must stay on and connected to the internet
- the public link changes each time you start the tunnel
- your JSON data and Excel template stay on your computer
- if `cloudflared` is not installed, install Cloudflare Tunnel first

Cloudflare docs:

- [TryCloudflare Quick Tunnels](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/)
- [Cloudflare Zero Trust plans](https://www.cloudflare.com/plans/zero-trust-services/)

## Local data files

- `data/preview-store.json`
- `data/inventory-store.json`
