var builder = WebApplication.CreateBuilder(args);

// 配置跨域：允许前端插件发起的请求
builder.Services.AddCors(options => {
    options.AddPolicy("AllowAll", policy => {
        policy.AllowAnyOrigin()
              .AllowAnyMethod()
              .AllowAnyHeader();
    });
});

var app = builder.Build();

// 使用跨域策略
app.UseCors("AllowAll");

// 定义测试接口
app.MapGet("/ping", () => {
    var time = DateTime.Now.ToString("HH:mm:ss");

    // 在终端强制打印一行字
    Console.WriteLine($"[收到请求] 正在与 Excel 握手... 当前时间: {time}");

    return new {
        status = "Success",
        message = "胖核心已连接！",
        timestamp = time
    };
});

// 启动在 5000 端口
app.Run("http://localhost:5000");