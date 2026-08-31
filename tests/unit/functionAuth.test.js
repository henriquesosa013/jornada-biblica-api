import { register , login } from '../../middleware/functionAuth.js'

describe('functionauthtest', () => {
  test('register pega a senha e faz uma criptografia', async () => {
    // Arrange (organizar dados)
    const password = "henrique";
    // Act (chamar a função)
    const resultado = await register(password)
    // Assert (verificar resultado)
    expect(resultado).not.toBe(password)
  })
  test('login compara a senha e faz um boolean se esta certa ou errada', async () =>{
    // Arrange (organizar dados)
    const passwordcrpt = "henrique";
    const resultado = await register(passwordcrpt)
    // Act (chamar a função)
    const password = "henrique"
    const resultlogin = await login(password,resultado)
    // Assert (verificar resultado)
    expect(resultlogin).toBe(true)
  })
 
})



