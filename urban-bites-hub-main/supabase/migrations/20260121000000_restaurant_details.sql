-- Create restaurant_bank_details table
CREATE TABLE IF NOT EXISTS public.restaurant_bank_details (
    restaurant_id UUID PRIMARY KEY REFERENCES public.restaurants(id) ON DELETE CASCADE,
    account_number TEXT NOT NULL,
    ifsc_code TEXT NOT NULL,
    account_holder_name TEXT NOT NULL,
    bank_name TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Create restaurant_operating_hours table
CREATE TABLE IF NOT EXISTS public.restaurant_operating_hours (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    restaurant_id UUID REFERENCES public.restaurants(id) ON DELETE CASCADE NOT NULL,
    day_of_week TEXT NOT NULL, -- 'Monday', 'Tuesday', etc.
    opening_time TIME,
    closing_time TIME,
    is_open BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    UNIQUE(restaurant_id, day_of_week)
);

-- Enable RLS
ALTER TABLE public.restaurant_bank_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_operating_hours ENABLE ROW LEVEL SECURITY;

-- Policies for restaurant_bank_details
CREATE POLICY "Restaurants can view their own bank details"
    ON public.restaurant_bank_details FOR SELECT
    USING (auth.uid() IN (
        SELECT owner_id FROM public.restaurants WHERE id = restaurant_bank_details.restaurant_id
    ));

CREATE POLICY "Restaurants can insert/update their own bank details"
    ON public.restaurant_bank_details FOR ALL
    USING (auth.uid() IN (
        SELECT owner_id FROM public.restaurants WHERE id = restaurant_bank_details.restaurant_id
    ));

-- Policies for restaurant_operating_hours
CREATE POLICY "Public can view operating hours"
    ON public.restaurant_operating_hours FOR SELECT
    TO authenticated, anon
    USING (true);

CREATE POLICY "Restaurants can manage their operating hours"
    ON public.restaurant_operating_hours FOR ALL
    USING (auth.uid() IN (
        SELECT owner_id FROM public.restaurants WHERE id = restaurant_operating_hours.restaurant_id
    ));

-- Storage Bucket for Documents
INSERT INTO storage.buckets (id, name, public)
VALUES ('restaurant-documents', 'restaurant-documents', true)
ON CONFLICT (id) DO NOTHING;

-- Policies for storage.objects (restaurant-documents)
-- Note: We use a DO block to safely check if policy exists or just use distinct names
-- For simplicity in this migration, we assume policies don't exist yet for this specific bucket logic
-- or we rely on the user to handle conflicts if they re-run.
-- A safe way is to drop and recreate.

DROP POLICY IF EXISTS "Restaurants can upload their own documents" ON storage.objects;
CREATE POLICY "Restaurants can upload their own documents"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'restaurant-documents' AND
    (auth.uid() IN (
        SELECT owner_id FROM public.restaurants 
        WHERE id::text = (storage.foldername(name))[1]
    ))
);

DROP POLICY IF EXISTS "Restaurants can read their own documents" ON storage.objects;
CREATE POLICY "Restaurants can read their own documents"
ON storage.objects FOR SELECT
TO authenticated
USING (
    bucket_id = 'restaurant-documents' AND
    (auth.uid() IN (
        SELECT owner_id FROM public.restaurants 
        WHERE id::text = (storage.foldername(name))[1]
    ))
);

-- Allow admins to read all documents (optional but good)
DROP POLICY IF EXISTS "Admins can read all documents" ON storage.objects;
CREATE POLICY "Admins can read all documents"
ON storage.objects FOR SELECT
TO authenticated
USING (
    bucket_id = 'restaurant-documents' AND
    public.has_role(auth.uid(), 'admin')
);
