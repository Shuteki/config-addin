export function showStatus(message: string, type: 'info' | 'success' | 'error' = 'info') {
  const statusText = document.getElementById("status-text");
  if (statusText) {
    statusText.innerText = message;
    if (type === 'error') statusText.style.color = "red";
    else if (type === 'success') statusText.style.color = "green";
    else statusText.style.color = "#666";
  }
}