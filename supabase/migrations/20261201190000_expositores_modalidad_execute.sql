-- La vista pública llama a modalidad_de_clase. anon y authenticated necesitan execute,
-- igual que clase_jinete y tipo_categoria. La función solo clasifica un texto.

grant execute on function public.modalidad_de_clase(text, text) to anon, authenticated;
