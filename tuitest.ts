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

console.log(ansi.format(`${betfairOrange}${blackText}${ansi.style.bold} ${"DataCollector v1".padEnd(140)}${ansi.style.reset}`));