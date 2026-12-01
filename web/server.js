// Startup file for cPanel "Setup Node.js App" (Phusion Passenger).
// Passenger sets PORT (sometimes a socket path, so it is not parsed as a number).
// Locally: `npm run build && npm start`. On Ubuntu: run by systemd, see deploy/install.sh.
const { createServer } = require("node:http");
const next = require("next");

const port = process.env.PORT || 3000;
const app = next({ dev: false, dir: __dirname });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const server = createServer((req, res) => handle(req, res));
  const ready = () => console.log(`howmuchwaterdidaiused działa na ${process.env.HOST ? process.env.HOST + ":" : ""}${port}`);
  // HOST=127.0.0.1 behind a reverse proxy (install.sh with a domain), otherwise all interfaces
  if (process.env.HOST) server.listen(port, process.env.HOST, ready);
  else server.listen(port, ready);
});
