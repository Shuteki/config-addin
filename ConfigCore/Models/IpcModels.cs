using System.Text.Json;

namespace ConfigCore.Models
{
    public class IpcRequest
    {
        public string Action { get; set; } = string.Empty;
        public JsonElement Payload { get; set; }
    }

    public class IpcResponse
    {
        public bool Success { get; set; }
        public string Message { get; set; } = string.Empty;
        public object? Data { get; set; }

        public static IpcResponse Ok(object? data = null) => new() { Success = true, Data = data };
        public static IpcResponse Fail(string message) => new() { Success = false, Message = message };
    }
}