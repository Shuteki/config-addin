export class IpcClient {
  static async send<T = any>(action: string, payload: any = {}) {
    try {
      const response = await fetch("http://localhost:5000/api/rpc", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          Action: action,
          Payload: payload,
        }),
      });

      const result = await response.json();
      return result;

    } catch (error: any) {
      // 🚨 核心拦截逻辑：针对底层的网络断开进行精准翻译
      if (error.message.includes("Failed to fetch") || error.name === "TypeError") {
        return {
          success: false,
          message: "无法连接到 C# 胖核心！\n" + 
                   "👉 1. 请检查终端是否已运行 `dotnet run`。\n" + 
                   "👉 2. 刚才改代码是不是把后端关了忘记开？\n" + 
                   "👉 3. 检查后端是否因为前一次报错崩溃退出了。"
        };
      }

      // 其他未知的代码执行错误
      return { 
        success: false, 
        message: "RPC 调用发生未知异常: " + error.message 
      };
    }
  }
}