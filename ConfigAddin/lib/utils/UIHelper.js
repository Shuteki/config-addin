"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.showStatus = showStatus;
function showStatus(message, type) {
    if (type === void 0) { type = 'info'; }
    var statusText = document.getElementById("status-text");
    if (statusText) {
        statusText.innerText = message;
        if (type === 'error')
            statusText.style.color = "red";
        else if (type === 'success')
            statusText.style.color = "green";
        else
            statusText.style.color = "#666";
    }
}
//# sourceMappingURL=UIHelper.js.map