// Using a single function to handle multiple signals
function handle(signal: string) {
  console.log(`Received ${signal}`);
  running = false;
}

process.on("SIGTERM", handle);
process.on("SIGINT", handle);

let running = true;

async function main() {
  while (running) {
    console.log("Running...");
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}

main();
