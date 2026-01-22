-- Add is_veg column to restaurants
ALTER TABLE public.restaurants 
ADD COLUMN is_veg BOOLEAN DEFAULT false;
