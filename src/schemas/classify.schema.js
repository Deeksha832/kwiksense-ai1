import { z } from 'zod';

export const CATEGORIES = [
  'ORDER_STATUS',
  'CANCELLATION',
  'RETURN_REFUND',
  'ADDRESS_CHANGE',
  'PAYMENT_ISSUE',
  'PRODUCT_QUERY',
  'OTHER',
];

const MESSAGE_ERROR = 'message must be 1-2000 characters';
const MERCHANT_ERROR = 'merchant_id must be a string';

// Validates the request body. trim() runs before the length checks.
export const requestSchema = z.object(
  {
    message: z
      .string({ required_error: MESSAGE_ERROR, invalid_type_error: MESSAGE_ERROR })
      .trim()
      .min(1, MESSAGE_ERROR)
      .max(2000, MESSAGE_ERROR),
    merchant_id: z.string({ invalid_type_error: MERCHANT_ERROR }).optional(),
  },
  { invalid_type_error: 'request body must be a JSON object' },
);

export const categorySchema = z.enum(CATEGORIES);

// Body of POST /reviews/:id/correction.
export const correctionSchema = z.object({ corrected_category: categorySchema }).strict();

// Validates what the model returned. We never trust it blindly.
export const llmOutputSchema = z
  .object({
    category: categorySchema,
    confidence: z.number().min(0).max(1),
    order_id: z.string().nullable(),
    needs_human: z.boolean(),
    reason: z.string().trim().min(1).max(300),
  })
  .strict();

// Sent to OpenAI so the model is constrained to this shape.
// Strict mode needs every field listed in "required" and no extra properties.
export const llmJsonSchema = {
  type: 'object',
  properties: {
    category: { type: 'string', enum: CATEGORIES },
    confidence: { type: 'number', description: 'Between 0 and 1' },
    order_id: { type: ['string', 'null'] },
    needs_human: { type: 'boolean' },
    reason: { type: 'string', description: 'One short sentence' },
  },
  required: ['category', 'confidence', 'order_id', 'needs_human', 'reason'],
  additionalProperties: false,
};
