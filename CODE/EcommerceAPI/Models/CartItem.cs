using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

[Table("cart_items")]
public class CartItem
{
    [Key]
    public int cart_id { get; set; }

    [MaxLength(100)]
    public string? session_id { get; set; }

    public int? user_id { get; set; }

    public int product_id { get; set; }

    [Range(1, int.MaxValue)]
    public int quantity { get; set; }
}