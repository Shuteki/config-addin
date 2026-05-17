export async function getWorkbookUrl(): Promise<string> {
  let workbookUrl = Office.context.document.url;
  if (!workbookUrl) {
    workbookUrl = await new Promise<string>((resolve) => {
      Office.context.document.getFilePropertiesAsync((res) => {
        resolve(res.status === Office.AsyncResultStatus.Succeeded ? res.value.url : "");
      });
    });
  }
  return workbookUrl || "";
}