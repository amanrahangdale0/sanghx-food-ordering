-- Add type column to restaurants table to distinguish between restaurants and grocery stores
CREATE TYPE restaurant_type AS ENUM ('restaurant', 'grocery');

ALTER TABLE public.restaurants 
ADD COLUMN type restaurant_type NOT NULL DEFAULT 'restaurant';

-- Update existing records if needed (optional, assuming all current are restaurants)
