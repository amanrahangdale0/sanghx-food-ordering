-- Add featured column to restaurants
ALTER TABLE public.restaurants 
ADD COLUMN featured BOOLEAN DEFAULT false;
