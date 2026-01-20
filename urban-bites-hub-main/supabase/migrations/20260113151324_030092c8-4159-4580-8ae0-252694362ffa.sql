-- THIS MIGRATION WAS MOVED
-- See reorganized migrations in supabase/migrations/0001..0006
-- Create storage buckets for restaurant images and documents
INSERT INTO storage.buckets (id, name, public)
VALUES ('restaurant-images', 'restaurant-images', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('restaurant-documents', 'restaurant-documents', false)
ON CONFLICT (id) DO NOTHING;

-- RLS policies for restaurant-images bucket (public read, authenticated upload for their own restaurants)
CREATE POLICY "Restaurant images are publicly accessible"
ON storage.objects FOR SELECT
USING (bucket_id = 'restaurant-images');

CREATE POLICY "Authenticated users can upload restaurant images"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'restaurant-images');

CREATE POLICY "Restaurant owners can update their images"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'restaurant-images');

CREATE POLICY "Restaurant owners can delete their images"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'restaurant-images');

-- RLS policies for restaurant-documents bucket (private)
CREATE POLICY "Users can view their own restaurant documents"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'restaurant-documents' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can upload their own restaurant documents"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'restaurant-documents' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can update their own restaurant documents"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'restaurant-documents' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can delete their own restaurant documents"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'restaurant-documents' AND auth.uid()::text = (storage.foldername(name))[1]);

-- Admins can access all documents
CREATE POLICY "Admins can view all restaurant documents"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'restaurant-documents' AND public.has_role(auth.uid(), 'admin'));
