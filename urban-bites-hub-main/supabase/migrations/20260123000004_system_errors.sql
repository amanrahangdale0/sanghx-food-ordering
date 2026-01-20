-- Create system_errors table if it doesn't exist
CREATE TABLE IF NOT EXISTS public.system_errors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    error_code TEXT,
    message TEXT,
    stack_trace TEXT,
    user_id UUID REFERENCES auth.users(id),
    metadata JSONB
);

-- Enable RLS
ALTER TABLE public.system_errors ENABLE ROW LEVEL SECURITY;

-- Policies
-- Admins can view all errors
CREATE POLICY "Admins can view all system errors"
    ON public.system_errors
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.user_roles
            WHERE user_id = auth.uid()
            AND role = 'admin'
        )
    );

-- Authenticated users can insert errors (logging)
CREATE POLICY "Users can log system errors"
    ON public.system_errors
    FOR INSERT
    TO authenticated
    WITH CHECK (true);

-- Anon users can insert errors (logging login failures etc)
CREATE POLICY "Anon can log system errors"
    ON public.system_errors
    FOR INSERT
    TO anon
    WITH CHECK (true);
