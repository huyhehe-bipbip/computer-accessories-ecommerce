
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

[Table("orders")]
public class Order
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public int order_id { get; set; }

    [Required]
    [MaxLength(100)]
    public string customer_name { get; set; } = string.Empty;

    [Required]
    [MaxLength(20)]
    public string phone_number { get; set; } = string.Empty;

    [Required]
    [MaxLength(500)]
    public string shipping_address { get; set; } = string.Empty;

    [Column(TypeName = "decimal(18,2)")]
    public decimal total_amount { get; set; }

    [MaxLength(50)]
    public string? order_status { get; set; } = "Pending";

    [Column(TypeName = "datetime")]
    public DateTime? created_at { get; set; }

    // Tai khoan Member; null neu khach mua Guest
    public int? user_id { get; set; }

    // Phuong thuc thanh toan: COD / QR
    [Required]
    [MaxLength(20)]
    public string payment_method { get; set; } = "COD";

    // Trang thai thanh toan: Pending / Paid / Failed
    [Required]
    [MaxLength(20)]
    public string payment_status { get; set; } = "Pending";

    [Column(TypeName = "decimal(18,2)")]
    public decimal discount_amount { get; set; } = 0;

    [Column(TypeName = "decimal(18,2)")]
    public decimal shipping_fee { get; set; } = 30000;

    [MaxLength(50)]
    public string? coupon_code { get; set; }
}
