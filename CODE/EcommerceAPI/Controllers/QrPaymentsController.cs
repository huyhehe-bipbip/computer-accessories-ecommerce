using EcommerceAPI.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.ComponentModel.DataAnnotations;

// ==========================================
// THANH TOAN QR MO PHONG (TASK-10)
// Guest, Member va Admin deu dung duoc; quyen duoc kiem tra
// o Backend (Member: user_id, Guest: ma don + so dien thoai).
// Dat trong controller rieng de khong sua PaymentsController cu.
// ==========================================

[Route("api/qr-payments")]
[ApiController]
public class QrPaymentsController : ControllerBase
{
    private readonly QrPaymentService _service;

    public QrPaymentsController(
        AppDbContext context,
        IConfiguration configuration,
        ILogger<QrPaymentsController> logger)
    {
        _service = new QrPaymentService(context, configuration, logger);
    }

    // ==========================================
    // THONG TIN THANH TOAN CUA DON HANG
    // POST: api/qr-payments/{id}/info
    // ==========================================

    [AllowAnonymous]
    [HttpPost("{id:int}/info")]
    public async Task<IActionResult> GetInfo(
        int id,
        [FromBody] InfoRequest? request = null)
    {
        var (actor, error) = _service.ResolveActor(User, Request.Headers);

        if (error != null)
        {
            return StatusCode(error.StatusCode, error.Body);
        }

        var result = await _service.GetPaymentInfoAsync(
            actor!,
            id,
            request?.phone_number);

        return StatusCode(result.StatusCode, result.Body);
    }

    // ==========================================
    // XAC NHAN THANH TOAN MO PHONG
    // POST: api/qr-payments/{id}/confirm
    // ==========================================

    [AllowAnonymous]
    [HttpPost("{id:int}/confirm")]
    public async Task<IActionResult> Confirm(
        int id,
        [FromBody] ConfirmRequest request)
    {
        var (actor, error) = _service.ResolveActor(User, Request.Headers);

        if (error != null)
        {
            return StatusCode(error.StatusCode, error.Body);
        }

        var result = await _service.ConfirmPaymentAsync(
            actor!,
            id,
            request.amount,
            request.transfer_content,
            request.phone_number);

        return StatusCode(result.StatusCode, result.Body);
    }

    // ==========================================
    // REQUEST MODELS
    // ==========================================

    public class InfoRequest
    {
        // Guest dung de xac minh chu don. Member khong can.
        [MaxLength(20)]
        public string? phone_number { get; set; }
    }

    public class ConfirmRequest
    {
        [Required]
        public decimal? amount { get; set; }

        [Required]
        [MaxLength(50)]
        public string? transfer_content { get; set; }

        [MaxLength(20)]
        public string? phone_number { get; set; }
    }
}
