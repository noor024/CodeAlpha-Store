
import mongoose from "mongoose";

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    description: {
      type: String,
      required: true
    },

    price: {
      type: Number,
      required: true,
      min: 0
    },
    originalPrice: {
      type: Number,
      default: 0,
      min: 0
    },

    category: {
      type: String,
      required: true
    },
    brand: { type: String, trim: true, default: "", index: true },
    sku: { type: String, trim: true, default: "" },

    image: {
      type: String,
      default: ""
    },
    images: [{ type: String }],
    highlights: [{ type: String, trim: true }],
    variants: [{
      name: { type: String, trim: true },
      options: [{ type: String, trim: true }],
    }],
    specifications: [{
      key: { type: String, trim: true },
      value: { type: String, trim: true },
    }],
    tags: [{ type: String, trim: true }],
    isFeatured: { type: Boolean, default: false },

    stock: {
      type: Number,
      default: 0,
      min: 0
    },

    rating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5
    },

    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
  },
  {
    timestamps: true
  }
);

const Product = mongoose.model("Product", productSchema);

export default Product;

