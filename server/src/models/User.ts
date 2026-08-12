import bcrypt from 'bcryptjs';

export async function hashPassword(password: string): Promise<string> {
  const salt = await bcrypt.genSalt(10);
  return await bcrypt.hash(password, salt);
}

export async function matchPassword(enteredPassword: string, hashedPassword?: string): Promise<boolean> {
  if (!hashedPassword) return false;
  return await bcrypt.compare(enteredPassword, hashedPassword);
}
