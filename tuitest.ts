import ansi from 'ansi-escape-sequences'

interface ansirgb {
    rgb(r: number, g: number, b: number): string;
    bgRgb(r: number, g: number, b: number): string;
}

const ansirgb: ansirgb = {
    rgb(r: number, g: number, b: number): string {
        return `\x1b[38;2;${r};${g};${b}m`;
    },
    bgRgb(r: number, g: number, b: number): string {
        return `\x1b[48;2;${r};${g};${b}m`;
    }
}
const betfairOrange = ansirgb.bgRgb(247, 220, 103);
const blackText = ansirgb.rgb(0, 0, 0);
const spinnerChars = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
let spinnerIndex = 0;


async function main() {
    while (true) {
        spinnerIndex = (spinnerIndex + 1) % spinnerChars.length;
        console.log(ansi.erase.display(2));
        console.log(ansi.cursor.position(1, 1));
        console.log(ansi.format(`${betfairOrange}${ansi.style.bold}${blackText}${` ${spinnerChars[spinnerIndex]} DataCollector v1`.padEnd(140)}${ansi.style.reset}`));

        console.log(ansi.cursor.position(20, 1));
        console.log(ansi.format(`${betfairOrange}${blackText}${ansi.style.bold} ${"Ctrl-C to Exit".padEnd(140)}${ansi.style.reset}`));

        await new Promise(resolve => setTimeout(resolve, 1000));
    }
}

main();