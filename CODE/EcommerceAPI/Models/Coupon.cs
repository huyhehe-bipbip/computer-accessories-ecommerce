
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

[Table("coupons")]
public class Coupon
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public int coupon_id { get; set; }

    [Required]
    [MaxLength(50)]
    public string coupon_code { get; set; } = string.Empty;

    // Percent / Fixed
    [Required]
    [MaxLength(20)]
    public string discount_type { get; set; } = "Percent";

    [Column(TypeName = "decimal(18,2)")]
    public decimal discount_value { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal min_order_amount { get; set; } = 0;

    [Column(TypeName = "decimal(18,2)")]
    public decimal? max_discount_amount { get; set; }

    public int? usage_limit { get; set; }

    public int used_count { get; set; } = 0;

    [Column(TypeName = "datetime2")]
    public DateTime? start_date { get; set; }

    [Column(TypeName = "datetime2")]
    public DateTime? end_date { get; set; }

    public bool is_active { get; set; } = true;

    [Column(TypeName = "datetime2")]
    public DateTime created_at { get; set; } = DateTime.Now;
}
