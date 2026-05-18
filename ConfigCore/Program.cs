using ConfigCore.Services;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowAll", policy =>
    {
        policy.AllowAnyOrigin()
              .AllowAnyMethod()
              .AllowAnyHeader();
    });
});

var app = builder.Build();

app.UseCors("AllowAll");

app.UseDefaultFiles();
app.UseStaticFiles();

app.MapGet("/ping", () =>
{
    var time = DateTime.Now.ToString("HH:mm:ss");
    Console.WriteLine($"[收到请求] 正在与 Excel 握手... 当前时间: {time}");
    return new
    {
        status = "Success",
        message = "胖核心已连接！",
        timestamp = time
    };
});

app.MapPost("/api/rpc", (ConfigCore.Models.IpcRequest request) => RpcService.HandleRequest(request));

app.Run();