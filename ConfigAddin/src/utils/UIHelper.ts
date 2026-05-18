export function showStatus(message: string, type: 'info' | 'success' | 'error' = 'info') {
  const statusCon = document.getElementById("status-console");
  const statusText = document.getElementById("status-text");

  if (!statusCon || !statusText) return;

  statusText.innerText = message;
  statusCon.classList.remove("status-error", "status-success", "status-info");

  if (type === "error") {
    statusCon.classList.add("status-error");
  } else if (type === "success") {
    statusCon.classList.add("status-success");
  } else {
    statusCon.classList.add("status-info");
  }
}