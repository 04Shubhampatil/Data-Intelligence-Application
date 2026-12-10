// pm2: the website https://resourcedata.co.in on the CloudPanel VPS (runs as the "resourcedata" site user).
// CloudPanel's Node.js site proxies resourcedata.co.in to 127.0.0.1:3002.
// Settings come from ~/resourcedata/.env (database, secrets, document folder); deploys never touch that file.
// First start:  pm2 start ~/resourcedata/ecosystem.config.cjs && pm2 save   (the deploy script does this)
const HOME = "/home/resourcedata/resourcedata";
module.exports = {
  apps: [
    {
      name: "resourcedata",
      cwd: `${HOME}/app`,
      script: "apps/web/server.js",
      interpreter: "node",
      node_args: `--env-file=${HOME}/.env`,
      env: { NODE_ENV: "production", PORT: "3002", HOSTNAME: "127.0.0.1" },
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      max_memory_restart: "1500M",
      time: true,
    },
  ],
};
