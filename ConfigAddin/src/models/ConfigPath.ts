import { ConfigMarker } from "./ConfigMarker";

export class ConfigPath {
    readonly marker: ConfigMarker;
    dataPath: string;
    codePath: string;
    rulesPath: string;

    constructor(marker: ConfigMarker) {
        this.marker = marker;
        this.dataPath = marker.params[0] || "";
        this.codePath = marker.params[1] || "";
        this.rulesPath = marker.params[2] || "";
    }

    get exportPath(): string {
        return this.dataPath;
    }

    set exportPath(value: string) {
        this.dataPath = value;
    }

    format(targetSheet: Excel.Worksheet): void {
        const pRange = targetSheet.getRange(this.marker.address);
        pRange.format.fill.clear();
        pRange.format.font.color = "#A9A9A9";
        pRange.format.font.size = 9;
        pRange.format.font.italic = true;
        pRange.format.font.bold = false;
    }

    writeBack(targetSheet: Excel.Worksheet): void {
        const pRange = targetSheet.getRange(this.marker.address);
        pRange.values = [[`♂P<${this.dataPath},${this.codePath},${this.rulesPath}>`]];
    }
}